// Simulation worker-thread entry.
//
// Built by electron-forge as .vite/build/sim-worker.js (third build entry in
// forge.config.js, sharing vite.main.config.ts) and spawned per run by
// simulation/sim-runner.ts. Keeping the trials off the main thread leaves the
// window responsive while progress events still flow.
//
// Protocol (mirrored by sim-runner.ts):
//   main → worker:  { kind: 'run', ...SimJob }
//   worker → main:  { kind: 'progress', completedTrials, totalTrials }
//                   { kind: 'result', output }
//                   { kind: 'error', message }

import { parentPort } from 'node:worker_threads';
import { executeSimJob, type SimJob } from './simulation/sim-job';

if (!parentPort) {
  throw new Error('sim-worker.ts must run as a worker_threads Worker');
}

const port = parentPort;

port.on('message', (msg: unknown) => {
  const job = msg as ({ kind?: string } & SimJob);
  if (job?.kind !== 'run') return;

  try {
    const output = executeSimJob(job, progress => {
      port.postMessage({
        kind: 'progress',
        completedTrials: progress.completedTrials,
        totalTrials: progress.totalTrials,
      });
    });
    port.postMessage({ kind: 'result', output });
  } catch (err) {
    port.postMessage({
      kind: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
});
