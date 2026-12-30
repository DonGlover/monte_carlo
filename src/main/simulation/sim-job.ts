// Shared simulation-job dispatch — used by the worker-thread entry
// (src/main/sim-worker.ts) and by the in-process fallback in sim-runner.ts.
// Pure computation: no electron, no DB. The job payload must stay
// JSON-serializable because it crosses the worker boundary via postMessage.

import { runParametricSimulation } from './parametric-engine';
import { runHistoricalSimulation } from './historical-engine';
import type { SimulationInput, SimulationOutput, SimulationProgress } from './types';
import type { HistoricalDataRow } from '../../renderer/types/models';

export type SimEngine = 'parametric' | 'historical';

export interface SimJob {
  engine: SimEngine;
  input: SimulationInput;
  /** Required when engine === 'historical' (bootstrap series from the DB). */
  historicalData?: HistoricalDataRow[];
}

export type SimProgressListener = (progress: SimulationProgress) => void;

/** Run a simulation job synchronously. Throws on invalid input/engine. */
export function executeSimJob(job: SimJob, onProgress?: SimProgressListener): SimulationOutput {
  if (job.engine === 'historical') {
    if (!job.historicalData || job.historicalData.length === 0) {
      throw new Error('No historical data found. The database may not have been seeded properly.');
    }
    return runHistoricalSimulation(job.input, job.historicalData, onProgress);
  }
  if (job.engine === 'parametric') {
    return runParametricSimulation(job.input, onProgress);
  }
  throw new Error(`Unknown engine "${job.engine}"`);
}
