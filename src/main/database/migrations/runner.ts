import { getDb } from '../connection';
import { refreshHistoricalData } from '../seed/historical-data';

export function runMigrations(): void {
  const db = getDb();

  // Ensure migrations tracking table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id   INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      ran_at TEXT NOT NULL
    );
  `);

  const rows = db.prepare('SELECT name FROM _migrations').all();
  const ran = rows.map((r: any) => r.name as string);

  const migrations: Array<{ name: string; up: () => void }> = [
    { name: '001_initial_schema', up: initialSchema },
    { name: '002_person_rmd_start_age', up: addPersonRmdStartAge },
    { name: '003_stock_lot_term', up: addStockLotTerm },
    { name: '004_refresh_historical_data', up: refreshHistoricalSeries },
  ];

  for (const migration of migrations) {
    if (!ran.includes(migration.name)) {
      migration.up();
      db.prepare('INSERT INTO _migrations (name, ran_at) VALUES (?, ?)').run(
        migration.name,
        new Date().toISOString()
      );
    }
  }
}

function initialSchema(): void {
  const db = getDb();

  db.exec(`
    -- 3.1 scenarios
    CREATE TABLE IF NOT EXISTS scenarios (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      name               TEXT NOT NULL,
      created_at         TEXT,
      updated_at         TEXT,
      household_type     TEXT DEFAULT 'Single',
      current_year       INTEGER,
      sim_params         TEXT,
      tax_engine_id      TEXT DEFAULT 'flat_rate',
      active_budget_tier TEXT DEFAULT 'targeted',
      notes              TEXT
    );

    -- 3.2 persons
    CREATE TABLE IF NOT EXISTS persons (
      id                       INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id              INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
      slot                     INTEGER NOT NULL,
      birth_date               TEXT,
      retirement_year          INTEGER,
      plan_through_year        INTEGER,
      gross_salary             REAL,
      annual_raise_pct         REAL,
      glide_path_year          INTEGER,
      glide_path_amount        REAL,
      contrib_401k_pct         REAL,
      contrib_employer_match_pct REAL,
      contrib_employer_match_cap REAL,
      contrib_ira              REAL,
      contrib_roth_ira         REAL,
      contrib_taxable          REAL,
      auto_escalation_rate     REAL,
      contrib_target_account_id INTEGER,
      UNIQUE(scenario_id, slot)
    );

    -- 3.3 accounts
    CREATE TABLE IF NOT EXISTS accounts (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id        INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
      scenario_id      INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
      account_type     TEXT NOT NULL,
      label            TEXT,
      balance          REAL NOT NULL DEFAULT 0,
      equity_alloc_pct REAL,
      cost_basis       REAL,
      sort_order       INTEGER NOT NULL DEFAULT 0
    );

    -- 3.4 income_streams
    CREATE TABLE IF NOT EXISTS income_streams (
      id                       INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id              INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
      person_id                INTEGER REFERENCES persons(id) ON DELETE CASCADE,
      type                     TEXT NOT NULL,
      label                    TEXT,
      amount                   REAL,
      start_year               INTEGER,
      end_year                 INTEGER,
      has_cola                 INTEGER DEFAULT 0,
      cola_effectiveness       REAL DEFAULT 1.0,
      survivor_pct             REAL,
      annuity_type             TEXT,
      annuity_cost_basis       REAL,
      annuity_expected_return  REAL,
      annuity_basis_recovered  REAL DEFAULT 0,
      sort_order               INTEGER NOT NULL DEFAULT 0
    );

    -- 3.5 budget_items
    CREATE TABLE IF NOT EXISTS budget_items (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id      INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
      category         TEXT NOT NULL,
      label            TEXT,
      amount_targeted  REAL DEFAULT 0,
      amount_fallback  REAL DEFAULT 0,
      amount_lean      REAL DEFAULT 0,
      notes            TEXT,
      sort_order       INTEGER NOT NULL DEFAULT 0
    );

    -- 3.6 stock_lots
    CREATE TABLE IF NOT EXISTS stock_lots (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id           INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
      lot_type              TEXT NOT NULL,
      acquisition_date      TEXT,
      vest_date             TEXT,
      shares                REAL,
      cost_basis_per_share  REAL,
      assumed_price         REAL,
      sale_year             INTEGER,
      withholding_pct       REAL,
      sell_on_vest          INTEGER DEFAULT 0,
      loss_carryforward     REAL,
      sort_order            INTEGER NOT NULL DEFAULT 0
    );

    -- 3.7 simulation_runs
    CREATE TABLE IF NOT EXISTS simulation_runs (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id         INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
      ran_at              TEXT,
      engine              TEXT,
      tax_engine_id       TEXT,
      inputs_snapshot     TEXT,
      trial_count         INTEGER,
      success_rate        REAL,
      median_balance      REAL,
      p10_balance         REAL,
      p25_balance         REAL,
      p75_balance         REAL,
      p90_balance         REAL,
      mean_balance        REAL,
      min_balance         REAL,
      max_balance         REAL,
      failure_count       INTEGER,
      median_depletion_year TEXT,
      note                TEXT
    );

    -- 3.8 trial_results
    CREATE TABLE IF NOT EXISTS trial_results (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id         INTEGER NOT NULL REFERENCES simulation_runs(id) ON DELETE CASCADE,
      trial_num      INTEGER,
      final_balance  REAL,
      depleted       INTEGER DEFAULT 0,
      depletion_year INTEGER
    );

    -- 3.9 historical_data
    CREATE TABLE IF NOT EXISTS historical_data (
      year          INTEGER PRIMARY KEY,
      equity_return REAL,
      bond_return   REAL,
      cpi           REAL
    );
  `);
}
function addPersonRmdStartAge(): void {
  const db = getDb();
  db.exec(`
    ALTER TABLE persons ADD COLUMN rmd_start_age INTEGER;
  `);
}

/**
 * 003: explicit capital-gains term ('Long'/'Short') on stock lots. The
 * spreadsheet's Stock Schedule tab carries a per-lot Term column (free text);
 * the engine honors explicit labels and derives the term from the holding
 * period when blank (see rsu-deposits.ts). NULL = derive.
 */
function addStockLotTerm(): void {
  const db = getDb();
  db.exec(`
    ALTER TABLE stock_lots ADD COLUMN term TEXT;
  `);
}

/**
 * 004: refresh the historical reference series to the Damodaran vintage in
 * MonteCarlo.xlsx (Dec 2026 reconciliation). Databases seeded before this
 * migration carried an older extract, and seedHistoricalData() no-ops when
 * rows exist — so this force-refreshes. Reference data, no editing UI.
 */
function refreshHistoricalSeries(): void {
  refreshHistoricalData();
}