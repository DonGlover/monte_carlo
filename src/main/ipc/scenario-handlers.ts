import { ipcMain } from 'electron';
import { getDb } from '../database/connection';

const DEFAULT_SIM_PARAMS = {
  equity_mean: { value: 0.07, note: null },
  equity_stddev: { value: 0.15, note: null },
  bond_mean: { value: 0.035, note: null },
  bond_stddev: { value: 0.06, note: null },
  inflation_mean: { value: 0.035, note: null },
  inflation_stddev: { value: 0.015, note: null },
  healthcare_inflation_rate: { value: 0.065, note: null },
  healthcare_premium: { value: 0.025, note: null },
  ss_cola_effectiveness: { value: 0.75, note: null },
  effective_income_tax_rate: { value: 0.16, note: null },
  spending_flexibility_pct: { value: 0.15, note: null },
  // Sheet default (Results!I23): base spending × (1 − drop) once one spouse
  // exits the planning horizon (Couple households only).
  survivor_spending_drop: { value: 0.15, note: null },
  healthcare_premium_vs_cpi: { value: 0.025, note: null },
  cash_reserve_enabled: { value: true, note: null },
  cash_reserve_rate: { value: 0.02, note: null },
  starting_cash_reserve: { value: 0, note: null },
  pre_retirement_equity_alloc: 0.80,
  post_retirement_equity_alloc: 0.60,
  withdrawal_order: 'taxable,tax_deferred,roth',
  rmd_start_age: 73,
  standard_deduction: 35500,
  ss_taxable_fraction: 0.85,
  pension_taxable_fraction: 1.0,
  annuity_taxable_fraction: 1.0,
  capital_gains_rate: 0.15,
  state_income_tax_rate: 0.0,
  spending_phasedown_year: null,
  spending_phasedown_pct: 0.0,
  trial_count: 1000,
  bootstrap_block_length: 5,
  random_seed: null,
  inflation_source_historical: 'historical',
};

export function registerScenarioHandlers(): void {
  // NOTE: call getDb() inside each handler invocation — capturing it here at
  // registration time would leave a stale (closed) connection after app:reset
  // closes and reopens the database.

  ipcMain.handle('scenario:list', () => {
    const db = getDb();
    return db
      .prepare(`
        SELECT s.id, s.name, s.created_at, s.updated_at, s.household_type,
               s.current_year, s.active_budget_tier,
               r.ran_at AS last_run_at, r.success_rate AS last_success_rate
        FROM scenarios s
        LEFT JOIN simulation_runs r ON r.id = (
          SELECT id FROM simulation_runs WHERE scenario_id = s.id ORDER BY ran_at DESC LIMIT 1
        )
        ORDER BY s.created_at DESC
      `)
      .all();
  });

  ipcMain.handle('scenario:get', (_event, id: number) => {
    const db = getDb();
    const scenario = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(id);
    if (!scenario) return null;

    const persons = db.prepare('SELECT * FROM persons WHERE scenario_id = ? ORDER BY slot').all(id);
    const accounts = db.prepare('SELECT * FROM accounts WHERE scenario_id = ? ORDER BY sort_order').all(id);
    const incomeStreams = db.prepare('SELECT * FROM income_streams WHERE scenario_id = ? ORDER BY sort_order').all(id);
    const budgetItems = db.prepare('SELECT * FROM budget_items WHERE scenario_id = ? ORDER BY sort_order').all(id);
    const stockLots = db.prepare('SELECT * FROM stock_lots WHERE scenario_id = ? ORDER BY sort_order').all(id);

    return { ...scenario as object, persons, accounts, incomeStreams, budgetItems, stockLots };
  });

  ipcMain.handle('scenario:create', (_event, name: string) => {
    const db = getDb();
    const now = new Date().toISOString();
    const result = db
      .prepare(`
        INSERT INTO scenarios (name, created_at, updated_at, household_type, current_year, sim_params, tax_engine_id, active_budget_tier)
        VALUES (?, ?, ?, 'Single', ?, ?, 'flat_rate', 'targeted')
      `)
      .run(name, now, now, new Date().getFullYear(), JSON.stringify(DEFAULT_SIM_PARAMS));

    const scenarioId = result.lastInsertRowid as number;

    // Create default person slot 1
    db.prepare(`
      INSERT INTO persons (scenario_id, slot, contrib_401k_pct, contrib_employer_match_pct,
        contrib_employer_match_cap, contrib_ira, contrib_roth_ira, contrib_taxable, auto_escalation_rate)
      VALUES (?, 1, 0, 0, 0, 0, 0, 0, 0)
    `).run(scenarioId);

    return scenarioId;
  });

  ipcMain.handle('scenario:update', (_event, id: number, fields: Record<string, unknown>) => {
    const db = getDb();
    const allowed = ['name', 'household_type', 'current_year', 'sim_params', 'tax_engine_id', 'active_budget_tier', 'notes'];
    const updates = Object.keys(fields).filter(k => allowed.includes(k));
    if (updates.length === 0) return;

    const sets = updates.map(k => `${k} = ?`).join(', ');
    const values = updates.map(k => fields[k]);
    db.prepare(`UPDATE scenarios SET ${sets}, updated_at = ? WHERE id = ?`).run(
      ...values,
      new Date().toISOString(),
      id
    );
    return db.prepare('SELECT * FROM scenarios WHERE id = ?').get(id);
  });

  ipcMain.handle('scenario:delete', (_event, id: number) => {
    const db = getDb();
    // Child rows (persons, accounts, income_streams, budget_items, stock_lots,
    // simulation_runs, trial_results) are removed by ON DELETE CASCADE —
    // requires PRAGMA foreign_keys = ON (set in openDb).
    db.prepare('DELETE FROM scenarios WHERE id = ?').run(id);
  });

  ipcMain.handle('scenario:duplicate', (_event, id: number) => {
    const db = getDb();
    const src = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!src) throw new Error('Scenario not found');

    // Wrapped in a transaction so a mid-way failure cannot leave a half-cloned
    // scenario behind.
    const duplicateTx = db.transaction((): number => {
      const now = new Date().toISOString();
      const newName = `${src.name} (copy)`;
      const res = db
        .prepare(`
          INSERT INTO scenarios (name, created_at, updated_at, household_type, current_year, sim_params, tax_engine_id, active_budget_tier, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(newName, now, now, src.household_type, src.current_year, src.sim_params, src.tax_engine_id, src.active_budget_tier, src.notes);
      const newId = res.lastInsertRowid as number;

      // Clone persons. contrib_target_account_id is remapped in a second pass
      // below (account IDs do not exist yet at this point).
      const persons = db.prepare('SELECT * FROM persons WHERE scenario_id = ?').all(id) as Record<string, unknown>[];
      const personMap = new Map<number, number>();
      for (const p of persons) {
        const pr = db
          .prepare(`
            INSERT INTO persons (scenario_id, slot, birth_date, retirement_year, plan_through_year,
              gross_salary, annual_raise_pct, glide_path_year, glide_path_amount,
              contrib_401k_pct, contrib_employer_match_pct, contrib_employer_match_cap,
              contrib_ira, contrib_roth_ira, contrib_taxable, auto_escalation_rate,
              contrib_target_account_id, rmd_start_age)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(newId, p.slot, p.birth_date, p.retirement_year, p.plan_through_year,
            p.gross_salary, p.annual_raise_pct, p.glide_path_year, p.glide_path_amount,
            p.contrib_401k_pct, p.contrib_employer_match_pct, p.contrib_employer_match_cap,
            p.contrib_ira, p.contrib_roth_ira, p.contrib_taxable, p.auto_escalation_rate,
            null, p.rmd_start_age ?? null);
        personMap.set(p.id as number, pr.lastInsertRowid as number);
      }

      // Clone accounts. Person references must resolve within this scenario —
      // a missing mapping is a hard error (falling back to the source ID would
      // attach the clone's children to ANOTHER scenario's person).
      const accounts = db.prepare('SELECT * FROM accounts WHERE scenario_id = ?').all(id) as Record<string, unknown>[];
      const accountMap = new Map<number, number>();
      for (const a of accounts) {
        const mappedPersonId = personMap.get(a.person_id as number);
        if (mappedPersonId === undefined) {
          throw new Error(`Account ${a.id} references person ${a.person_id} which does not belong to scenario ${id}`);
        }
        const ar = db.prepare(`
          INSERT INTO accounts (person_id, scenario_id, account_type, label, balance, equity_alloc_pct, cost_basis, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(mappedPersonId, newId, a.account_type, a.label, a.balance, a.equity_alloc_pct, a.cost_basis, a.sort_order);
        accountMap.set(a.id as number, ar.lastInsertRowid as number);
      }

      // Second pass: remap each person's contribution target account to its clone.
      const remapTarget = db.prepare('UPDATE persons SET contrib_target_account_id = ? WHERE id = ?');
      for (const p of persons) {
        const oldTarget = p.contrib_target_account_id as number | null;
        if (oldTarget != null) {
          const newTarget = accountMap.get(oldTarget);
          if (newTarget === undefined) {
            throw new Error(`Person ${p.id} references account ${oldTarget} which does not belong to scenario ${id}`);
          }
          remapTarget.run(newTarget, personMap.get(p.id as number));
        }
      }

      // Clone income streams
      const streams = db.prepare('SELECT * FROM income_streams WHERE scenario_id = ?').all(id) as Record<string, unknown>[];
      for (const s of streams) {
        let mappedPersonId: number | null = null;
        if (s.person_id != null) {
          const mapped = personMap.get(s.person_id as number);
          if (mapped === undefined) {
            throw new Error(`Income stream ${s.id} references person ${s.person_id} which does not belong to scenario ${id}`);
          }
          mappedPersonId = mapped;
        }
        db.prepare(`
          INSERT INTO income_streams (scenario_id, person_id, type, label, amount, start_year, end_year,
            has_cola, cola_effectiveness, survivor_pct, annuity_type, annuity_cost_basis,
            annuity_expected_return, annuity_basis_recovered, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(newId, mappedPersonId,
          s.type, s.label, s.amount, s.start_year, s.end_year, s.has_cola, s.cola_effectiveness,
          s.survivor_pct, s.annuity_type, s.annuity_cost_basis, s.annuity_expected_return,
          s.annuity_basis_recovered, s.sort_order);
      }

      // Clone budget items
      const items = db.prepare('SELECT * FROM budget_items WHERE scenario_id = ?').all(id) as Record<string, unknown>[];
      for (const b of items) {
        db.prepare(`
          INSERT INTO budget_items (scenario_id, category, label, amount_targeted, amount_fallback, amount_lean, notes, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(newId, b.category, b.label, b.amount_targeted, b.amount_fallback, b.amount_lean, b.notes, b.sort_order);
      }

      // Clone stock lots
      const lots = db.prepare('SELECT * FROM stock_lots WHERE scenario_id = ?').all(id) as Record<string, unknown>[];
      for (const l of lots) {
        db.prepare(`
          INSERT INTO stock_lots (scenario_id, lot_type, acquisition_date, vest_date, shares,
            cost_basis_per_share, assumed_price, sale_year, withholding_pct, sell_on_vest, loss_carryforward, term, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(newId, l.lot_type, l.acquisition_date, l.vest_date, l.shares, l.cost_basis_per_share,
          l.assumed_price, l.sale_year, l.withholding_pct, l.sell_on_vest, l.loss_carryforward, l.term, l.sort_order);
      }

      // Note: simulation_runs NOT copied per spec
      return newId;
    });

    return duplicateTx();
  });
}
