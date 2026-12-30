// sim-runner.ts — worker dispatch with in-process fallback.
//
// The worker bundle (.vite/build/sim-worker.js) only exists after an
// electron-forge build, so under vitest runSimulationJob always takes the
// in-process fallback path. These tests pin that the fallback yields output
// identical to a direct engine call, forwards progress events, and
// propagates job errors with their original messages.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { runSimulationJob } from '../src/main/simulation/sim-runner';
import { runParametricSimulation } from '../src/main/simulation/parametric-engine';
import type { SimulationInput } from '../src/main/simulation/types';
import type { SimJob } from '../src/main/simulation/sim-job';
import type { SimParams } from '../src/renderer/types/models';

// ── Fixtures (mirrors phase4-historical.test.ts) ─────────────────────────

function makeSimParams(overrides: Partial<SimParams> = {}): SimParams {
  return {
    equity_mean: { value: 0.07, note: null },
    equity_stddev: { value: 0.15, note: null },
    bond_mean: { value: 0.035, note: null },
    bond_stddev: { value: 0.06, note: null },
    inflation_mean: { value: 0.03, note: null },
    inflation_stddev: { value: 0.015, note: null },
    healthcare_inflation_rate: { value: 0.065, note: null },
    healthcare_premium: { value: 0.025, note: null },
    ss_cola_effectiveness: { value: 0.75, note: null },
    effective_income_tax_rate: { value: 0.16, note: null },
    spending_flexibility_pct: { value: 0.0, note: null },
    survivor_spending_drop: { value: 0.15, note: null },
    healthcare_premium_vs_cpi: { value: 0.025, note: null },
    cash_reserve_enabled: { value: false, note: null },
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
    spending_start_year: null,
    trial_count: 100,
    bootstrap_block_length: 5,
    random_seed: 42,
    inflation_source_historical: 'historical',
    ...overrides,
  };
}

function makeSimInput(overrides: Partial<SimParams> = {}): SimulationInput {
  return {
    currentYear: 2026,
    householdType: 'Single',
    activeBudgetTier: 'targeted',
    simParams: makeSimParams(overrides),
    persons: [{
      id: 1,
      slot: 1,
      birthDate: '1970-01-01',
      retirementYear: 2025, // already retired
      planThroughYear: 2030, // 5-year horizon
      grossSalary: 0,
      annualRaisePct: 0,
      glidePathYear: null,
      glidePathAmount: null,
      contrib401kPct: 0,
      contribEmployerMatchPct: 0,
      contribEmployerMatchCap: 0,
      contribIra: 0,
      contribRothIra: 0,
      contribTaxable: 0,
      autoEscalationRate: 0,
      contribTargetAccountId: null,
      rmdStartAge: 75,
    }],
    accounts: [{
      id: 1,
      personId: 1,
      accountType: 'ira',
      label: 'Test IRA',
      balance: 1_000_000,
      equityAllocPct: null,
      costBasis: 1_000_000,
      sortOrder: 0,
    }],
    incomeStreams: [{
      id: 1,
      personId: 1,
      type: 'ss',
      label: 'SS',
      amount: 30000,
      startYear: 2026,
      endYear: null,
      hasCola: true,
      colaEffectiveness: 0.75,
      survivorPct: null,
      annuityType: null,
      annuityCostBasis: null,
      annuityExpectedReturn: null,
      annuityBasisRecovered: 0,
    }],
    baseSpending: 60000,
    healthcareSpending: 6000,
    taxEngineId: 'flat_rate',
  };
}

describe('runSimulationJob', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parametric job: fallback output matches a direct engine run', async () => {
    // The fallback may announce itself via console.warn — keep test output clean.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input = makeSimInput();

    const viaRunner = await runSimulationJob({ engine: 'parametric', input });
    const direct = runParametricSimulation(input);

    expect(viaRunner).toEqual(direct);
  });

  it('forwards progress events from the engine', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input = makeSimInput();

    const events: Array<{ completedTrials: number; totalTrials: number }> = [];
    await runSimulationJob({ engine: 'parametric', input }, p => events.push(p));

    // The engine reports every 50 trials, then unconditionally once more at
    // the end (parametric-engine.ts "Final progress").
    expect(events.map(e => e.completedTrials)).toEqual([50, 100, 100]);
    expect(events.every(e => e.totalTrials === 100)).toBe(true);
  });

  it('rejects an unknown engine with the original message', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const job = { engine: 'bogus', input: makeSimInput() } as unknown as SimJob;
    await expect(runSimulationJob(job)).rejects.toThrow('Unknown engine "bogus"');
  });

  it('rejects a historical job with no data', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(
      runSimulationJob({ engine: 'historical', input: makeSimInput(), historicalData: [] }),
    ).rejects.toThrow('No historical data found');
  });
});
