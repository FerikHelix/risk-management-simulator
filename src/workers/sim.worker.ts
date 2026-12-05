/// <reference lib="webworker" />
import { simulateRange } from '../engine/simulate.ts';
import { computeBands } from '../engine/stats.ts';
import type { Job } from '../engine/scheduler.ts';

const PROGRESS_EVERY_MS = 50;

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  try {
    let last = performance.now();
    const progress = (n: number) => {
      const now = performance.now();
      if (now - last >= PROGRESS_EVERY_MS) {
        last = now;
        postMessage({ id, type: 'progress', n });
      }
    };
    if (job.kind === 'chunk') {
      const out = simulateRange(job.cfg, job.winRate, job.start, job.end, progress);
      postMessage({ id, type: 'done', result: out }, [out.equity.buffer]);
    } else {
      const bands = computeBands(job.matrix, job.nPaths, job.nPoints, progress);
      postMessage({ id, type: 'done', result: bands }, [
        bands.p5.buffer, bands.p25.buffer, bands.p50.buffer, bands.p75.buffer, bands.p95.buffer,
      ]);
    }
  } catch (err) {
    postMessage({ id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
