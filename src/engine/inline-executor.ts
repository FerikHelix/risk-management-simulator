import type { Bands } from './types.ts';
import type { ChunkResult, Executor, Job } from './scheduler.ts';
import { simulateRange } from './simulate.ts';
import { computeBands } from './stats.ts';

/**
 * Runs jobs in the current thread, one macrotask per job. Used in tests and as a fallback where
 * Web Workers are unavailable. `delayMs` lets tests reorder job completion.
 */
export function inlineExecutor(size = 1, delayMs: (job: Job) => number = () => 0): Executor {
  let generation = 0;
  const run = (job: Job, onPaths: (n: number) => void): Promise<ChunkResult | Bands> => {
    const gen = generation;
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (gen !== generation) return; // cancelled: the scheduler has already rejected
        try {
          resolve(job.kind === 'chunk'
            ? simulateRange(job.cfg, job.winRate, job.start, job.end, onPaths)
            : computeBands(job.matrix, job.nPaths, job.nPoints, onPaths));
        } catch (err) {
          reject(err);
        }
      }, delayMs(job));
    });
  };
  return {
    size,
    run: run as Executor['run'],
    cancel() {
      generation++;
    },
  };
}
