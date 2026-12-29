/**
 * Test helper: creates an in-memory SQLite DB with the full schema,
 * injects it via setDb(), and returns the DB instance for assertions.
 */
import Database from 'better-sqlite3';
import { setDb, closeDb, getDb } from '../src/main/database/connection';

/** Full schema DDL extracted from runner.ts migration 001. */
const SCHEMA_SQL = `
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
    rmd_start_age            INTEGER,
    UNIQUE(scenario_id, slot)
  );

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
    term                  TEXT,
    sort_order            INTEGER NOT NULL DEFAULT 0
  );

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

  CREATE TABLE IF NOT EXISTS trial_results (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id         INTEGER NOT NULL REFERENCES simulation_runs(id) ON DELETE CASCADE,
    trial_num      INTEGER,
    final_balance  REAL,
    depleted       INTEGER DEFAULT 0,
    depletion_year INTEGER
  );

  CREATE TABLE IF NOT EXISTS historical_data (
    year          INTEGER PRIMARY KEY,
    equity_return REAL,
    bond_return   REAL,
    cpi           REAL
  );
`;

/**
 * Creates a fresh in-memory SQLite database with the full schema
 * and injects it as the application DB singleton.
 */
export function setupTestDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);
  setDb(db);
  return db;
}

/**
 * Tears down the test DB.
 */
export function teardownTestDb(): void {
  closeDb();
}

/**
 * Creates a minimal scenario and person for tests that need one.
 * Returns { scenarioId, personId }.
 */
export function createTestScenario(db: Database.Database, name = 'Test Scenario'): { scenarioId: number; personId: number } {
  const now = new Date().toISOString();
  const result = db
    .prepare(`INSERT INTO scenarios (name, created_at, updated_at, household_type, current_year, sim_params, active_budget_tier)
              VALUES (?, ?, ?, 'Single', 2026, '{}', 'targeted')`)
    .run(name, now, now);
  const scenarioId = result.lastInsertRowid as number;

  const personResult = db
    .prepare(`INSERT INTO persons (scenario_id, slot) VALUES (?, 1)`)
    .run(scenarioId);
  const personId = personResult.lastInsertRowid as number;

  return { scenarioId, personId };
}
