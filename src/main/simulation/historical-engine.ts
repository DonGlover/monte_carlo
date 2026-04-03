// Historical Bootstrap Monte Carlo Engine
// Samples blocks of consecutive years from historical data to preserve autocorrelation

import type {
  SimulationInput, SimulationOutput, TrialOutput, SimulationProgress,
  DetailedTrialOutput, YearSnapshot,
} from './types';
import type { HistoricalDataRow } from '../../renderer/types/models';
import {
  createRng, normalDraw, runTrialWithReturns, computeStats,
} from './parametric-engine';
import { createTaxEngine } from './tax-engine/factory';

// ── Block bootstrap construction (spec 12.13) ──────────────────────────

interface BootstrapSeries {
  equityReturns: number[];
  bondReturns: number[];
  cpiRates: number[];
}

function buildBootstrapSeries(
  historicalData: HistoricalDataRow[],
  horizonYears: number,
  blockLength: number,
  rng: () => number,
): BootstrapSeries {
  const totalYears = historicalData.length;
  const maxStart = totalYears - blockLength; // spec: 97 - 5 = 92, giving 93 positions (0-92)
  const blocksNeeded = Math.ceil(horizonYears / blockLength);

  const equityReturns: number[] = [];
  const bondReturns: number[] = [];
  const cpiRates: number[] = [];

  for (let b = 0; b < blocksNeeded; b++) {
    const startIndex = Math.floor(rng() * (maxStart + 1)); // random integer [0, maxStart] inclusive
    for (let i = 0; i < blockLength; i++) {
      const row = historicalData[startIndex + i];
      equityReturns.push(row.equity_return);
      bondReturns.push(row.bond_return);
      cpiRates.push(row.cpi);
    }
  }

  // Truncate to exact horizon length
  return {
    equityReturns: equityReturns.slice(0, horizonYears),
    bondReturns: bondReturns.slice(0, horizonYears),
    cpiRates: cpiRates.slice(0, horizonYears),
  };
}

// ── Core engine ─────────────────────────────────────────────────────────

export function runHistoricalSimulation(
  input: SimulationInput,
  historicalData: HistoricalDataRow[],
  onProgress?: (progress: SimulationProgress) => void,
): SimulationOutput {
  const params = input.simParams;
  const trialCount = params.trial_count;
  const blockLength = params.bootstrap_block_length;
  const inflationSource = params.inflation_source_historical; // 'historical' or 'parametric'
  const rng = createRng(params.random_seed);
  const taxEngine = createTaxEngine(input.taxEngineId, params);

  // Planning horizon
  const maxPlanYear = Math.max(
    ...input.persons.map(p => p.planThroughYear),
  );
  const horizonYears = maxPlanYear - input.currentYear + 1;
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));

  const trials: TrialOutput[] = [];

  for (let trial = 0; trial < trialCount; trial++) {
    // Build bootstrapped return series for this trial
    const series = buildBootstrapSeries(historicalData, horizonYears, blockLength, rng);

    // Inflation: use bootstrapped CPI or parametric normal draw
    const inflationRates = inflationSource === 'historical'
      ? series.cpiRates
      : Array.from({ length: horizonYears }, () =>
          normalDraw(rng, params.inflation_mean.value, params.inflation_stddev.value));

    const result = runTrialWithReturns(
      input, params, horizonYears, maxPlanYear, earliestRetirement,
      series.equityReturns, series.bondReturns, inflationRates, taxEngine,
    );
    trials.push({ trialNum: trial, ...result });

    // Progress reporting every 50 trials
    if (onProgress && (trial + 1) % 50 === 0) {
      onProgress({ completedTrials: trial + 1, totalTrials: trialCount });
    }
  }

  // Final progress
  if (onProgress) {
    onProgress({ completedTrials: trialCount, totalTrials: trialCount });
  }

  return computeStats(trials);
}

/** Run a single historical trial and capture year-by-year snapshots for charting. */
export function runSingleHistoricalTrial(
  input: SimulationInput,
  historicalData: HistoricalDataRow[],
  seed: number | null,
): DetailedTrialOutput {
  const params = input.simParams;
  const blockLength = params.bootstrap_block_length;
  const inflationSource = params.inflation_source_historical;
  const rng = createRng(seed);
  const taxEngine = createTaxEngine(input.taxEngineId, params);

  const maxPlanYear = Math.max(...input.persons.map(p => p.planThroughYear));
  const horizonYears = maxPlanYear - input.currentYear + 1;
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));

  const series = buildBootstrapSeries(historicalData, horizonYears, blockLength, rng);

  const inflationRates = inflationSource === 'historical'
    ? series.cpiRates
    : Array.from({ length: horizonYears }, () =>
        normalDraw(rng, params.inflation_mean.value, params.inflation_stddev.value));

  const yearSnapshots: YearSnapshot[] = [];
  const result = runTrialWithReturns(
    input, params, horizonYears, maxPlanYear, earliestRetirement,
    series.equityReturns, series.bondReturns, inflationRates, taxEngine, yearSnapshots,
  );

  return { trialNum: 0, ...result, yearSnapshots };
}
