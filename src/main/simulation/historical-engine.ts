// Historical Bootstrap Monte Carlo Engine
// Samples blocks of consecutive years from historical data to preserve autocorrelation

import type {
  SimulationInput, SimulationOutput, TrialOutput, SimulationProgress,
  DetailedTrialOutput, YearSnapshot,
} from './types';
import type { HistoricalDataRow } from '../../renderer/types/models';
import {
  createRng, normalDraw, runTrialWithReturns, computeStats, validateSimulationInput,
} from './parametric-engine';
import type { DeterministicSequencePoint } from './parametric-engine';
import { createTaxEngine } from './tax-engine/factory';

// ── Block bootstrap construction (spec 12.13) ──────────────────────────

interface BootstrapSeries {
  equityReturns: number[];
  bondReturns: number[];
  cpiRates: number[];
}

function expandDeterministicSeries(
  sequence: DeterministicSequencePoint[],
  horizonYears: number,
): BootstrapSeries {
  const last = sequence[sequence.length - 1] ?? { equityReturn: 0, bondReturn: 0, inflation: 0 };
  return {
    equityReturns: Array.from({ length: horizonYears }, (_, t) => sequence[t]?.equityReturn ?? last.equityReturn),
    bondReturns: Array.from({ length: horizonYears }, (_, t) => sequence[t]?.bondReturn ?? last.bondReturn),
    cpiRates: Array.from({ length: horizonYears }, (_, t) => sequence[t]?.inflation ?? last.inflation),
  };
}

function buildBootstrapSeries(
  historicalData: HistoricalDataRow[],
  horizonYears: number,
  rawBlockLength: number,
  rng: () => number,
): BootstrapSeries {
  const totalYears = historicalData.length;
  if (totalYears === 0) {
    throw new Error('Historical dataset is empty — cannot run bootstrap simulation.');
  }
  // Clamp block length to [1, dataset size]. A block longer than the dataset
  // would produce negative start indices; a zero/negative block length would
  // loop forever. sim_params can arrive unvalidated (e.g. JSON import).
  const blockLength = Math.max(1, Math.min(Math.floor(rawBlockLength), totalYears));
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
  deterministicSequence?: DeterministicSequencePoint[],
): SimulationOutput {
  const params = input.simParams;
  const trialCount = params.trial_count;
  validateSimulationInput(input, trialCount);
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
    const series = deterministicSequence && deterministicSequence.length > 0
      ? expandDeterministicSeries(deterministicSequence, horizonYears)
      : buildBootstrapSeries(historicalData, horizonYears, blockLength, rng);

    // Inflation: use bootstrapped CPI or parametric normal draw
    const inflationRates = deterministicSequence && deterministicSequence.length > 0
      ? series.cpiRates
      : inflationSource === 'historical'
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
  deterministicSequence?: DeterministicSequencePoint[],
): DetailedTrialOutput {
  const params = input.simParams;
  validateSimulationInput(input, 1);
  const blockLength = params.bootstrap_block_length;
  const inflationSource = params.inflation_source_historical;
  const rng = createRng(seed);
  const taxEngine = createTaxEngine(input.taxEngineId, params);

  const maxPlanYear = Math.max(...input.persons.map(p => p.planThroughYear));
  const horizonYears = maxPlanYear - input.currentYear + 1;
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));

  const series = deterministicSequence && deterministicSequence.length > 0
    ? expandDeterministicSeries(deterministicSequence, horizonYears)
    : buildBootstrapSeries(historicalData, horizonYears, blockLength, rng);

  const inflationRates = deterministicSequence && deterministicSequence.length > 0
    ? series.cpiRates
    : inflationSource === 'historical'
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
