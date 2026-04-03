import { ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import { getDb, getDbPath, closeDb, openDb } from '../database/connection';
import { runMigrations } from '../database/migrations/runner';
import { seedHistoricalData } from '../database/seed/historical-data';

export interface ImportJsonPreview {
  scenarioName: string;
  householdType: string;
  personCount: number;
  accountTotal: number;
  incomeStreamCount: number;
  budgetItemCount: number;
  monthlyBudgetTotal: number;
  stockLotCount: number;
}

// Holds parsed JSON between the preview call and the save call
let pendingImportData: unknown = null;

export function registerAppHandlers(): void {
  ipcMain.handle('app:reset', async () => {
    const dbPath = getDbPath();
    const dir = path.dirname(dbPath);

    // Timestamped backup filename
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const backupPath = path.join(dir, `monte-carlo-backup-${ts}.db`);

    // Close DB, copy to backup, remove original
    closeDb();
    fs.copyFileSync(dbPath, backupPath);
    fs.unlinkSync(dbPath);

    // Reopen fresh DB with schema + historical seed
    openDb(dbPath);
    runMigrations();
    seedHistoricalData();

    return { backupPath };
  });

  ipcMain.handle('app:import_json', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Select Import File',
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    let data: Record<string, unknown>;
    try {
      const raw = fs.readFileSync(result.filePaths[0], 'utf-8');
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error('Failed to read or parse JSON file');
    }

    const required = ['scenario', 'persons', 'accounts', 'income_streams', 'budget_items', 'stock_lots'];
    for (const key of required) {
      if (!data[key]) throw new Error(`Missing required key: ${key}`);
    }
    if (data['budget_amounts_unit'] !== 'monthly') {
      throw new Error('budget_amounts_unit must be "monthly"');
    }

    pendingImportData = data;

    const accounts = data['accounts'] as Array<Record<string, unknown>>;
    const budgetItems = data['budget_items'] as Array<Record<string, unknown>>;
    const persons = data['persons'] as Array<Record<string, unknown>>;
    const incomeStreams = data['income_streams'] as Array<Record<string, unknown>>;
    const stockLots = data['stock_lots'] as Array<Record<string, unknown>>;
    const scenario = data['scenario'] as Record<string, unknown>;

    const accountTotal = accounts.reduce((sum, a) => sum + ((a['balance'] as number) ?? 0), 0);
    const monthlyBudgetTotal = budgetItems.reduce((sum, b) => sum + ((b['amount_targeted'] as number) ?? 0), 0);

    const preview: ImportJsonPreview = {
      scenarioName: scenario['name'] as string,
      householdType: scenario['household_type'] as string,
      personCount: persons.length,
      accountTotal,
      incomeStreamCount: incomeStreams.length,
      budgetItemCount: budgetItems.length,
      monthlyBudgetTotal,
      stockLotCount: stockLots.length,
    };

    return preview;
  });

  ipcMain.handle('app:import_json_save', () => {
    if (!pendingImportData) throw new Error('No pending import data — call app:import_json first');
    const data = pendingImportData as Record<string, unknown>;
    pendingImportData = null;

    const db = getDb();

    const doImport = db.transaction(() => {
      const scenario = data['scenario'] as Record<string, unknown>;
      const persons = data['persons'] as Array<Record<string, unknown>>;
      const accounts = data['accounts'] as Array<Record<string, unknown>>;
      const incomeStreams = data['income_streams'] as Array<Record<string, unknown>>;
      const budgetItems = data['budget_items'] as Array<Record<string, unknown>>;
      const stockLots = data['stock_lots'] as Array<Record<string, unknown>>;

      // 1. Scenario
      const scenarioResult = db.prepare(`
        INSERT INTO scenarios (name, household_type, current_year, active_budget_tier, tax_engine_id, notes, sim_params)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        scenario['name'],
        scenario['household_type'],
        scenario['current_year'],
        scenario['active_budget_tier'],
        scenario['tax_engine_id'],
        scenario['notes'] ?? null,
        JSON.stringify(scenario['sim_params']),
      );
      const scenarioId = Number(scenarioResult.lastInsertRowid);

      // 2. Persons — build slot → id map
      const personMap: Record<number, number> = {};
      for (const p of persons) {
        const r = db.prepare(`
          INSERT INTO persons (scenario_id, slot, birth_date, retirement_year, plan_through_year,
            gross_salary, annual_raise_pct, glide_path_year, glide_path_amount,
            contrib_401k_pct, contrib_employer_match_pct, contrib_employer_match_cap,
            contrib_ira, contrib_roth_ira, contrib_taxable, auto_escalation_rate)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          scenarioId, p['slot'], p['birth_date'], p['retirement_year'], p['plan_through_year'],
          p['gross_salary'], p['annual_raise_pct'], p['glide_path_year'], p['glide_path_amount'],
          p['contrib_401k_pct'], p['contrib_employer_match_pct'], p['contrib_employer_match_cap'],
          p['contrib_ira'], p['contrib_roth_ira'], p['contrib_taxable'], p['auto_escalation_rate'],
        );
        personMap[p['slot'] as number] = Number(r.lastInsertRowid);
      }

      // 3. Accounts
      for (const a of accounts) {
        const personId = personMap[a['person_slot'] as number];
        if (personId === undefined) throw new Error(`Unknown person_slot: ${a['person_slot']}`);
        db.prepare(`
          INSERT INTO accounts (scenario_id, person_id, account_type, label, balance, equity_alloc_pct, cost_basis, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(scenarioId, personId, a['account_type'], a['label'], a['balance'],
          a['equity_alloc_pct'] ?? null, a['cost_basis'] ?? null, a['sort_order']);
      }

      // 4. Income streams
      for (const s of incomeStreams) {
        const personId = personMap[s['person_slot'] as number];
        if (personId === undefined) throw new Error(`Unknown person_slot: ${s['person_slot']}`);
        db.prepare(`
          INSERT INTO income_streams (scenario_id, person_id, type, label, amount, start_year, end_year,
            has_cola, cola_effectiveness, survivor_pct, annuity_type,
            annuity_cost_basis, annuity_expected_return, annuity_basis_recovered, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          scenarioId, personId, s['type'], s['label'], s['amount'], s['start_year'], s['end_year'] ?? null,
          s['has_cola'], s['cola_effectiveness'], s['survivor_pct'] ?? null, s['annuity_type'] ?? null,
          s['annuity_cost_basis'] ?? null, s['annuity_expected_return'] ?? null,
          s['annuity_basis_recovered'] ?? 0, s['sort_order'],
        );
      }

      // 5. Budget items — amounts already monthly, store directly (no ×12)
      for (const b of budgetItems) {
        db.prepare(`
          INSERT INTO budget_items (scenario_id, category, label, amount_targeted, amount_fallback, amount_lean, notes, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(scenarioId, b['category'], b['label'],
          b['amount_targeted'], b['amount_fallback'], b['amount_lean'],
          b['notes'] ?? null, b['sort_order']);
      }

      // 6. Stock lots
      for (const l of stockLots) {
        db.prepare(`
          INSERT INTO stock_lots (scenario_id, lot_type, acquisition_date, vest_date, shares,
            cost_basis_per_share, assumed_price, sale_year, withholding_pct, sell_on_vest,
            loss_carryforward, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          scenarioId, l['lot_type'], l['acquisition_date'] ?? null, l['vest_date'] ?? null, l['shares'],
          l['cost_basis_per_share'] ?? null, l['assumed_price'], l['sale_year'] ?? null,
          l['withholding_pct'] ?? null, l['sell_on_vest'] ?? 0, l['loss_carryforward'] ?? null, l['sort_order'],
        );
      }

      return scenarioId;
    });

    const scenarioId = doImport() as number;
    return { scenarioId };
  });
}
