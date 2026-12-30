// Main-process side of the simulation worker: spawns .vite/build/sim-worker.js
// (next to the bundled main.js) per run, forwards progress, and resolves with
// the SimulationOutput.
//
// Fallback: if the worker cannot be spawned or dies before producing a result
// (e.g. the app was launched outside electron-forge and sim-worker.js was
// never built), the job runs in-process instead — identical results, but
// blocking the main thread (the pre-worker behavior). A console.warn makes
// the degradation visible in the terminal.

import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { executeSimJob, type SimJob, type SimProgressListener } from './sim-job';
import type { SimulationOutput } from './types';

type WorkerMessage =
  | { kind: 'progress'; completedTrials: number; totalTrials: number }
  | { kind: 'result'; output: SimulationOutput }
  | { kind: 'error'; message: string };

const WORKER_FILENAME = 'sim-worker.js';

/**
 * The worker bundle sits next to the built main.js (.vite/build/). __dirname
 * is real in the bundled CJS main process; it does not exist under vite-node
 * (vitest), where a null return routes the job through the in-process path.
 */
function resolveWorkerPath(): string | null {
  if (typeof __dirname === 'undefined') return null;
  return path.join(__dirname, WORKER_FILENAME);
}

export function runSimulationJob(
  job: SimJob,
  onProgress?: SimProgressListener,
): Promise<SimulationOutput> {
  return new Promise<SimulationOutput>((resolve, reject) => {
    let worker: Worker | null = null;
    const workerPath = resolveWorkerPath();
    if (workerPath) {
      try {
        worker = new Worker(workerPath);
      } catch {
        worker = null;
      }
    }

    // No worker bundle resolvable here (vitest, or a synchronous spawn
    // failure — a missing file normally surfaces as an 'error' event below):
    // run in-process right away.
    if (!worker) {
      try {
        resolve(executeSimJob(job, onProgress));
      } catch (err) {
        reject(err);
      }
      return;
    }

    let settled = false;
    const terminate = () => {
      worker?.terminate().catch(() => { /* already gone */ });
    };
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
      terminate();
    };
    const runInProcess = (reason: string) => {
      console.warn(`[simulation] ${reason} — running in-process instead`);
      finish(() => {
        try {
          resolve(executeSimJob(job, onProgress));
        } catch (err) {
          reject(err);
        }
      });
    };

    worker.on('message', (msg: WorkerMessage) => {
      if (msg.kind === 'progress') {
        onProgress?.({ completedTrials: msg.completedTrials, totalTrials: msg.totalTrials });
      } else if (msg.kind === 'result') {
        finish(() => resolve(msg.output));
      } else if (msg.kind === 'error') {
        // The job itself failed inside the worker (e.g. input validation).
        // Retry in-process so the error surfaces through the normal throw
        // path with its original stack.
        runInProcess(`worker reported an error: ${msg.message}`);
      }
    });

    worker.on('error', err => {
      runInProcess(`worker error (${(err as Error)?.message ?? err})`);
    });

    worker.on('exit', code => {
      if (!settled) {
        runInProcess(`worker exited (code ${code}) before producing a result`);
      }
    });

    worker.postMessage({ kind: 'run', ...job });
  });
}
