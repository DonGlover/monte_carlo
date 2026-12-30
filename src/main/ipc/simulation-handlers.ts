// IPC handlers for simulation:run, simulation:runs, simulation:trials

import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { runSingleParametricTrial } from '../simulation/parametric-engine';
import { runSingleHistoricalTrial } from '../simulation/historical-engine';
import { runSimulationJob } from '../simulation/sim-runner';
import type { SimJob } from '../simulation/sim-job';
import type { SimulationInput, PersonInput, AccountInput, IncomeStreamInput } from '../simulation/types';
import type { SimParams, HistoricalDataRow } from '../../renderer/types/models';
import { getIrsRmdStartAge } from '../simulation/rmd-table';
import { parseBirthYear } from '../simulation/birth-year';
import { computeRsuDepositsByYear } from '../simulation/rsu-deposits';

/** Assemble SimulationInput from database records for a scenario. */
function assembleSimInput(scenarioId: number): SimulationInput {
  const db = getDb();

  const scenario = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(scenarioId) as any;
  if (!scenario) throw new Error(`Scenario ${scenarioId} not found`);

  let simParams: SimParams;
  try {
    simParams = JSON.parse(scenario.sim_params);
  } catch {
    throw new Error(
      `Scenario ${scenarioId} has corrupt sim_params (not valid JSON). ` +
      'Re-create the scenario or repair the sim_params column.',
    );
  }
  if (simParams == null || typeof simParams !== 'object') {
    throw new Error(`Scenario ${scenarioId} has invalid sim_params (expected a JSON object).`);
  }

  const personsRaw = db.prepare('SELECT * FROM persons WHERE scenario_id = ? ORDER BY slot').all(scenarioId) as any[];
  const persons: PersonInput[] = personsRaw.map(p => {
    // Determine per-person RMD start age:
    // 1. Use explicit override stored on person if set
    // 2. Otherwise derive from birth year per IRS SECURE 2.0 rules
    // 3. Fall back to global sim_params.rmd_start_age
    let rmdStartAge: number = simParams.rmd_start_age ?? 73;
    if (p.rmd_start_age != null) {
      rmdStartAge = p.rmd_start_age;
    } else if (p.birth_date) {
      // parseBirthYear avoids the UTC-parse/local-getFullYear drift that
      // would pick the wrong SECURE 2.0 age bracket for Jan-1 birth dates
      // west of UTC (e.g. '1951-01-01' → 1950 → start age 72 instead of 73).
      const birthYear = parseBirthYear(p.birth_date);
      if (birthYear !== null) rmdStartAge = getIrsRmdStartAge(birthYear);
    }
    return {
      id: p.id,
      slot: p.slot,
      birthDate: p.birth_date,
      retirementYear: p.retirement_year ?? (new Date().getFullYear() + 10),
      planThroughYear: p.plan_through_year ?? (new Date().getFullYear() + 30),
      grossSalary: p.gross_salary ?? 0,
      annualRaisePct: p.annual_raise_pct ?? 0,
      glidePathYear: p.glide_path_year,
      glidePathAmount: p.glide_path_amount,
      contrib401kPct: p.contrib_401k_pct ?? 0,
      contribEmployerMatchPct: p.contrib_employer_match_pct ?? 0,
      contribEmployerMatchCap: p.contrib_employer_match_cap ?? 0,
      contribIra: p.contrib_ira ?? 0,
      contribRothIra: p.contrib_roth_ira ?? 0,
      contribTaxable: p.contrib_taxable ?? 0,
      autoEscalationRate: p.auto_escalation_rate ?? 0,
      contribTargetAccountId: p.contrib_target_account_id,
      rmdStartAge,
    };
  });

  const accountsRaw = db.prepare('SELECT * FROM accounts WHERE scenario_id = ? ORDER BY sort_order').all(scenarioId) as any[];
  const accounts: AccountInput[] = accountsRaw.map(a => ({
    id: a.id,
    personId: a.person_id,
    accountType: a.account_type,
    label: a.label,
    balance: a.balance ?? 0,
    equityAllocPct: a.equity_alloc_pct,
    costBasis: a.cost_basis,
    sortOrder: a.sort_order ?? 0,
  }));

  const streamsRaw = db.prepare('SELECT * FROM income_streams WHERE scenario_id = ? ORDER BY sort_order').all(scenarioId) as any[];
  const incomeStreams: IncomeStreamInput[] = streamsRaw.map(s => ({
    id: s.id,
    personId: s.person_id,
    type: s.type,
    label: s.label,
    amount: s.amount ?? 0,
    startYear: s.start_year ?? scenario.current_year,
    endYear: s.end_year,
    hasCola: !!s.has_cola,
    colaEffectiveness: s.cola_effectiveness ?? 1.0,
    survivorPct: s.survivor_pct,
    annuityType: s.annuity_type,
    annuityCostBasis: s.annuity_cost_basis,
    annuityExpectedReturn: s.annuity_expected_return,
    annuityBasisRecovered: s.annuity_basis_recovered ?? 0,
  }));

  // RSU / stock-lot proceeds (Stocks tab) → fixed yearly deposits into the
  // first taxable account. Both engines consume input.rsuDepositsByYear; the
  // conversion model lives in rsu-deposits.ts (mirrors MonteCarlo.xlsx).
  const lotsRaw = db.prepare('SELECT * FROM stock_lots WHERE scenario_id = ? ORDER BY sort_order').all(scenarioId) as any[];
  const rsuDepositsByYear = computeRsuDepositsByYear(lotsRaw, scenario.current_year, {
    capitalGains: simParams.capital_gains_rate ?? 0.15,
    ordinary: simParams.effective_income_tax_rate?.value ?? 0.16,
  });

  const budgetItems = db.prepare('SELECT * FROM budget_items WHERE scenario_id = ?').all(scenarioId) as any[];
  const tier = scenario.active_budget_tier as 'targeted' | 'fallback' | 'lean';
  const amountCol = `amount_${tier}` as const;

  let baseSpendingTotal = 0;
  let healthcareSpendingTotal = 0;

  for (const item of budgetItems) {
    const monthlyAmount = item[amountCol] ?? 0;
    const annualAmount = monthlyAmount * 12;
    if (item.category === 'healthcare') {
      healthcareSpendingTotal += annualAmount;
    } else {
      baseSpendingTotal += annualAmount;
    }
  }

  return {
    currentYear: scenario.current_year,
    householdType: scenario.household_type,
    activeBudgetTier: tier,
    simParams,
    persons,
    accounts,
    incomeStreams,
    rsuDepositsByYear,
    baseSpending: baseSpendingTotal,
    healthcareSpending: healthcareSpendingTotal,
    taxEngineId: scenario.tax_engine_id,
  };
}

export function registerSimulationHandlers(): void {
    // ── simulation:delete_run ──
    ipcMain.handle('simulation:delete_run', async (_event, runId: number) => {
      const db = getDb();
      // Delete trial results first (FK constraint may cascade, but explicit for clarity)
      db.prepare('DELETE FROM trial_results WHERE run_id = ?').run(runId);
      db.prepare('DELETE FROM simulation_runs WHERE id = ?').run(runId);
      return;
    });
  // ── simulation:run ──
  ipcMain.handle('simulation:run', async (event, scenarioId: number, engine: string, note: string | null) => {
    const db = getDb();
    const scenario = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(scenarioId) as any;
    if (!scenario) throw new Error(`Scenario ${scenarioId} not found`);

    const simInput = assembleSimInput(scenarioId);

    // Create inputs snapshot
    const inputsSnapshot = JSON.stringify(simInput);

    // Run simulation with progress events. Send to the window that invoked
    // this handler (event.sender) — getFocusedWindow() can be null or a
    // different window if the user clicks away mid-run.
    const sender = event.sender;
    const onProgress = (p: { completedTrials: number; totalTrials: number }) => {
      if (!sender.isDestroyed()) {
        sender.send('simulation:progress', p);
      }
    };

    // Dispatch to a worker thread (sim-runner.ts) so the trial loop never
    // blocks the main process. Falls back to in-process execution if the
    // worker bundle is unavailable.
    let job: SimJob;
    if (engine === 'parametric') {
      job = { engine: 'parametric', input: simInput };
    } else if (engine === 'historical') {
      // Load historical data from DB in the main process — the worker has
      // no database access; the series travels with the job.
      const historicalData = db.prepare(
        'SELECT year, equity_return, bond_return, cpi FROM historical_data ORDER BY year'
      ).all() as HistoricalDataRow[];

      if (historicalData.length === 0) {
        throw new Error('No historical data found. The database may not have been seeded properly.');
      }

      job = { engine: 'historical', input: simInput, historicalData };
    } else {
      throw new Error(`Unknown engine "${engine}"`);
    }

    const output = await runSimulationJob(job, onProgress);

    // Store run in database
    const insertRun = db.prepare(`
      INSERT INTO simulation_runs
        (scenario_id, ran_at, engine, tax_engine_id, inputs_snapshot, trial_count,
         success_rate, median_balance, p10_balance, p25_balance, p75_balance, p90_balance,
         mean_balance, min_balance, max_balance, failure_count, median_depletion_year, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const runResult = insertRun.run(
      scenarioId,
      new Date().toISOString(),
      engine,
      scenario.tax_engine_id,
      inputsSnapshot,
      output.trialCount,
      output.successRate,
      output.medianBalance,
      output.p10Balance,
      output.p25Balance,
      output.p75Balance,
      output.p90Balance,
      output.meanBalance,
      output.minBalance,
      output.maxBalance,
      output.failureCount,
      output.medianDepletionYear,
      note,
    );

    const runId = runResult.lastInsertRowid as number;

    // Store individual trial results
    const insertTrial = db.prepare(`
      INSERT INTO trial_results (run_id, trial_num, final_balance, depleted, depletion_year)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertTrials = db.transaction(() => {
      for (const trial of output.trials) {
        insertTrial.run(runId, trial.trialNum, trial.finalBalance, trial.depleted ? 1 : 0, trial.depletionYear);
      }
    });
    insertTrials();

    return runId;
  });

  // ── simulation:runs ──
  ipcMain.handle('simulation:runs', (_event, scenarioId: number) => {
    const db = getDb();
    return db.prepare(`
      SELECT id, scenario_id, ran_at, engine, tax_engine_id, trial_count,
             success_rate, median_balance, p10_balance, p25_balance, p75_balance, p90_balance,
             mean_balance, min_balance, max_balance, failure_count, median_depletion_year, note
      FROM simulation_runs
      WHERE scenario_id = ?
      ORDER BY ran_at DESC
    `).all(scenarioId);
  });

  // ── simulation:trials ──
  ipcMain.handle('simulation:trials', (_event, runId: number) => {
    const db = getDb();
    return db.prepare(`
      SELECT trial_num, final_balance, depleted, depletion_year
      FROM trial_results
      WHERE run_id = ?
      ORDER BY trial_num
    `).all(runId);
  });

  // ── simulation:singleTrial ──
  // Runs a single trial and returns year-by-year snapshots for time-series chart
  ipcMain.handle('simulation:singleTrial', async (_event, scenarioId: number, engine: string) => {
    const db = getDb();
    const simInput = assembleSimInput(scenarioId);

    // Use a random seed for variety on each draw
    const seed = Math.floor(Math.random() * 2147483647);

    if (engine === 'parametric') {
      return runSingleParametricTrial(simInput, seed);
    } else if (engine === 'historical') {
      const historicalData = db.prepare(
        'SELECT year, equity_return, bond_return, cpi FROM historical_data ORDER BY year'
      ).all() as HistoricalDataRow[];

      if (historicalData.length === 0) {
        throw new Error('No historical data found.');
      }

      return runSingleHistoricalTrial(simInput, historicalData, seed);
    } else {
      throw new Error(`Unknown engine "${engine}"`);
    }
  });
}
