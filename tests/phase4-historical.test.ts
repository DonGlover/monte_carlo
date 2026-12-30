// Phase 4 — Unit tests for Historical Bootstrap Engine

import { describe, it, expect } from 'vitest';
import {
  createRng, normalDraw, runTrialWithReturns, computeStats,
  runParametricSimulation,
} from '../src/main/simulation/parametric-engine';
import { runHistoricalSimulation } from '../src/main/simulation/historical-engine';
import { FlatRateTaxEngine } from '../src/main/simulation/tax-engine/flat-rate';
import type { SimulationInput, TrialOutput, SimulationOutput } from '../src/main/simulation/types';
import type { HistoricalDataRow, SimParams } from '../src/renderer/types/models';

// ── Test fixtures ───────────────────────────────────────────────────────

/** Minimal sim params with annotated fields */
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

/** Generate synthetic historical data with known values */
function makeHistoricalData(count: number): HistoricalDataRow[] {
  const data: HistoricalDataRow[] = [];
  for (let i = 0; i < count; i++) {
    data.push({
      year: 1928 + i,
      equity_return: 0.08 + (i % 10) * 0.005,  // varies 0.08-0.125
      bond_return: 0.03 + (i % 5) * 0.002,       // varies 0.03-0.038
      cpi: 0.025 + (i % 7) * 0.001,              // varies 0.025-0.031
    });
  }
  return data;
}

/** Build a minimal SimulationInput for engine testing */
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
      rmdStartAge: 75, // born 1970 → IRS-derived (getIrsRmdStartAge)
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

// ── Shared function exports ─────────────────────────────────────────────

describe('createRng (exported)', () => {
  it('should produce deterministic output with a seed', () => {
    const rng1 = createRng(42);
    const rng2 = createRng(42);
    const seq1 = Array.from({ length: 10 }, () => rng1());
    const seq2 = Array.from({ length: 10 }, () => rng2());
    expect(seq1).toEqual(seq2);
  });

  it('should produce values in [0, 1)', () => {
    const rng = createRng(99);
    for (let i = 0; i < 100; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('normalDraw (exported)', () => {
  it('should produce approximately correct mean', () => {
    const rng = createRng(123);
    const draws = Array.from({ length: 10000 }, () => normalDraw(rng, 5.0, 1.0));
    const mean = draws.reduce((s, v) => s + v, 0) / draws.length;
    expect(mean).toBeCloseTo(5.0, 0); // within ~0.5 of 5.0
  });
});

describe('computeStats (exported)', () => {
  it('should compute success rate correctly', () => {
    const trials: TrialOutput[] = [
      { trialNum: 0, finalBalance: 100000, depleted: false, depletionYear: null },
      { trialNum: 1, finalBalance: 200000, depleted: false, depletionYear: null },
      { trialNum: 2, finalBalance: 0, depleted: true, depletionYear: 2040 },
      { trialNum: 3, finalBalance: 150000, depleted: false, depletionYear: null },
    ];
    const stats = computeStats(trials);
    expect(stats.trialCount).toBe(4);
    expect(stats.successRate).toBe(0.75);
    expect(stats.failureCount).toBe(1);
    expect(stats.medianDepletionYear).toBe(2040);
  });

  it('should compute percentiles', () => {
    // 10 trials with known balances
    const trials: TrialOutput[] = Array.from({ length: 10 }, (_, i) => ({
      trialNum: i,
      finalBalance: (i + 1) * 10000,
      depleted: false,
      depletionYear: null,
    }));
    const stats = computeStats(trials);
    expect(stats.minBalance).toBe(10000);
    expect(stats.maxBalance).toBe(100000);
    expect(stats.meanBalance).toBe(55000);
  });
});

describe('runTrialWithReturns (exported)', () => {
  it('should complete a trial with constant returns', () => {
    const input = makeSimInput();
    const params = input.simParams;
    const horizonYears = 5;
    const maxPlanYear = 2030;
    const earliestRetirement = 2025;

    // Constant returns: 7% equity, 3.5% bond, 3% inflation
    const equityReturns = Array(horizonYears).fill(0.07);
    const bondReturns = Array(horizonYears).fill(0.035);
    const inflationRates = Array(horizonYears).fill(0.03);

    const taxEngine = new FlatRateTaxEngine(
      params.effective_income_tax_rate.value,
      params.capital_gains_rate,
      params.state_income_tax_rate,
    );

    const result = runTrialWithReturns(
      input, params, horizonYears, maxPlanYear, earliestRetirement,
      equityReturns, bondReturns, inflationRates, taxEngine,
    );

    expect(result.finalBalance).toBeGreaterThan(0);
    expect(typeof result.depleted).toBe('boolean');
    expect(result.depletionYear === null || typeof result.depletionYear === 'number').toBe(true);
  });
});

// ── Block Bootstrap Construction ────────────────────────────────────────

describe('Historical Bootstrap Engine', () => {
  const historicalData = makeHistoricalData(97); // 97 rows matching Damodaran dataset size

  it('should run successfully with default settings', () => {
    const input = makeSimInput({ trial_count: 10 });
    const output = runHistoricalSimulation(input, historicalData);

    expect(output.trialCount).toBe(10);
    expect(output.trials).toHaveLength(10);
    expect(output.successRate).toBeGreaterThanOrEqual(0);
    expect(output.successRate).toBeLessThanOrEqual(1);
  });

  it('should produce deterministic results with the same seed', () => {
    const input = makeSimInput({ trial_count: 50, random_seed: 42 });
    const output1 = runHistoricalSimulation(input, historicalData);
    const output2 = runHistoricalSimulation(input, historicalData);

    expect(output1.successRate).toBe(output2.successRate);
    expect(output1.medianBalance).toBe(output2.medianBalance);
    expect(output1.trials.map(t => t.finalBalance)).toEqual(
      output2.trials.map(t => t.finalBalance),
    );
  });

  it('should produce different results with different seeds', () => {
    const input1 = makeSimInput({ trial_count: 50, random_seed: 1 });
    const input2 = makeSimInput({ trial_count: 50, random_seed: 2 });
    const output1 = runHistoricalSimulation(input1, historicalData);
    const output2 = runHistoricalSimulation(input2, historicalData);

    // Extremely unlikely to be identical with different seeds
    expect(output1.medianBalance).not.toBe(output2.medianBalance);
  });

  it('should produce output with correct shape', () => {
    const input = makeSimInput({ trial_count: 20 });
    const output = runHistoricalSimulation(input, historicalData);

    expect(output).toHaveProperty('trialCount', 20);
    expect(output).toHaveProperty('successRate');
    expect(output).toHaveProperty('medianBalance');
    expect(output).toHaveProperty('p10Balance');
    expect(output).toHaveProperty('p25Balance');
    expect(output).toHaveProperty('p75Balance');
    expect(output).toHaveProperty('p90Balance');
    expect(output).toHaveProperty('meanBalance');
    expect(output).toHaveProperty('minBalance');
    expect(output).toHaveProperty('maxBalance');
    expect(output).toHaveProperty('failureCount');
    expect(output).toHaveProperty('medianDepletionYear');
    expect(output).toHaveProperty('trials');
  });

  it('should handle different block lengths', () => {
    // Block length 1 = pure random year sampling (no autocorrelation)
    const input1 = makeSimInput({ trial_count: 20, bootstrap_block_length: 1 });
    const output1 = runHistoricalSimulation(input1, historicalData);
    expect(output1.trialCount).toBe(20);

    // Block length 10
    const input10 = makeSimInput({ trial_count: 20, bootstrap_block_length: 10 });
    const output10 = runHistoricalSimulation(input10, historicalData);
    expect(output10.trialCount).toBe(20);
  });

  it('should handle block length equal to horizon', () => {
    // planThroughYear = 2030, currentYear = 2026, horizon = 5
    // block length = 5 = exactly one block per trial
    const input = makeSimInput({ trial_count: 10, bootstrap_block_length: 5 });
    const output = runHistoricalSimulation(input, historicalData);
    expect(output.trialCount).toBe(10);
  });

  it('should use parametric inflation when inflation_source_historical is parametric', () => {
    const inputHist = makeSimInput({
      trial_count: 50,
      random_seed: 42,
      inflation_source_historical: 'historical',
    });
    const inputParam = makeSimInput({
      trial_count: 50,
      random_seed: 42,
      inflation_source_historical: 'parametric',
    });

    const outputHist = runHistoricalSimulation(inputHist, historicalData);
    const outputParam = runHistoricalSimulation(inputParam, historicalData);

    // Different inflation source should produce different results
    // (same seed, but the RNG sequence diverges because parametric inflation consumes extra draws)
    expect(outputHist.medianBalance).not.toBe(outputParam.medianBalance);
  });

  it('should report progress via callback', () => {
    const input = makeSimInput({ trial_count: 200 });
    const progressCalls: Array<{ completedTrials: number; totalTrials: number }> = [];

    runHistoricalSimulation(input, historicalData, (p) => {
      progressCalls.push({ ...p });
    });

    // Should have progress at 50, 100, 150, 200 (every 50 trials) + final
    expect(progressCalls.length).toBeGreaterThanOrEqual(4);
    // Last call should be complete
    const last = progressCalls[progressCalls.length - 1];
    expect(last.completedTrials).toBe(200);
    expect(last.totalTrials).toBe(200);
  });

  it('should match parametric engine when both use the same deterministic sequence', () => {
    const input = makeSimInput({
      trial_count: 10,
      random_seed: 123,
      inflation_source_historical: 'historical',
    });

    const deterministicSequence = [
      { equityReturn: 0.12, bondReturn: 0.03, inflation: 0.02 },
      { equityReturn: -0.08, bondReturn: 0.04, inflation: 0.025 },
      { equityReturn: 0.10, bondReturn: 0.02, inflation: 0.03 },
      { equityReturn: 0.05, bondReturn: 0.01, inflation: 0.02 },
      { equityReturn: -0.02, bondReturn: 0.03, inflation: 0.018 },
    ];

    const parametric = runParametricSimulation(input, undefined, deterministicSequence);
    const historical = runHistoricalSimulation(input, historicalData, undefined, deterministicSequence);

    expect(historical.successRate).toBe(parametric.successRate);
    expect(historical.medianBalance).toBe(parametric.medianBalance);
    expect(historical.failureCount).toBe(parametric.failureCount);
    expect(historical.trials.map(t => t.finalBalance)).toEqual(parametric.trials.map(t => t.finalBalance));
    expect(historical.trials.map(t => t.depleted)).toEqual(parametric.trials.map(t => t.depleted));
  });

  it('should handle longer horizon requiring multiple blocks', () => {
    // Override planThroughYear to create a 30-year horizon
    const input: SimulationInput = {
      ...makeSimInput({ trial_count: 10, bootstrap_block_length: 5 }),
      persons: [{
        id: 1, slot: 1, birthDate: '1970-01-01',
        retirementYear: 2025, planThroughYear: 2055, // 30-year horizon
        grossSalary: 0, annualRaisePct: 0,
        glidePathYear: null, glidePathAmount: null,
        contrib401kPct: 0, contribEmployerMatchPct: 0,
        contribEmployerMatchCap: 0, contribIra: 0,
        contribRothIra: 0, contribTaxable: 0,
        autoEscalationRate: 0, contribTargetAccountId: null,
        rmdStartAge: 75, // born 1970 → IRS-derived
      }],
    };

    // 30-year horizon with block length 5 = 6 blocks needed per trial
    const output = runHistoricalSimulation(input, historicalData);
    expect(output.trialCount).toBe(10);
    expect(output.trials).toHaveLength(10);
  });

  it('should not exceed historical data bounds', () => {
    // With 97 data points and block length 5, max_start = 92
    // Run many trials to exercise edge cases
    const input = makeSimInput({ trial_count: 500, random_seed: 12345 });
    // Should not throw
    const output = runHistoricalSimulation(input, historicalData);
    expect(output.trialCount).toBe(500);
  });

  it('should work with small historical dataset', () => {
    // Minimum viable: block_length rows of data
    const smallData = makeHistoricalData(10);
    const input = makeSimInput({ trial_count: 10, bootstrap_block_length: 5 });
    // max_start = 10 - 5 = 5, giving 6 possible positions
    const output = runHistoricalSimulation(input, smallData);
    expect(output.trialCount).toBe(10);
  });

  it('each trial should have valid output fields', () => {
    const input = makeSimInput({ trial_count: 20 });
    const output = runHistoricalSimulation(input, historicalData);

    for (const trial of output.trials) {
      expect(trial.trialNum).toBeGreaterThanOrEqual(0);
      expect(typeof trial.finalBalance).toBe('number');
      expect(typeof trial.depleted).toBe('boolean');
      if (trial.depleted) {
        expect(trial.depletionYear).toBeGreaterThanOrEqual(2026);
      } else {
        expect(trial.depletionYear).toBeNull();
      }
    }
  });
});
