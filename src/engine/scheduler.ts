import type { Bands, PathSummary, ProgressFn, SimConfig, SimResult } from './types.ts';
import { variantsFor } from './variants.ts';

export const CHUNK_PATHS = 250;

export type Job =
  | { kind: 'chunk'; cfg: SimConfig; winRate: number; start: number; end: number }
  | { kind: 'bands'; matrix: Float32Array; nPaths: number; nPoints: number };

export interface ChunkResult {
  paths: PathSummary[];
  equity: Float32Array;
}

/** Runs jobs somewhere: worker pool in the browser, in-process in tests. */
export interface Executor {
  readonly size: number;
  run(job: Job & { kind: 'chunk' }, onPaths: (pathsDone: number) => void): Promise<ChunkResult>;
  run(job: Job & { kind: 'bands' }, onPaths: (pathsDone: number) => void): Promise<Bands>;
  /** Stop all work immediately. The executor must be usable again afterwards. */
  cancel(): void;
}

interface Unit {
  cfgIndex: number;
  label: string;
  cfg: SimConfig;
  winRate: number;
  paths: PathSummary[];
  matrix: Float32Array;
  chunksLeft: number;
  result?: SimResult;
}

export function abortError(): DOMException {
  return new DOMException('Simulation cancelled', 'AbortError');
}

/**
 * Splits every config (and its stress-test variants) into fixed-size path chunks, runs them on the
 * executor, then computes percentile bands per unit. Results never depend on executor size or
 * completion order, because each path's random streams depend only on (seed, pathIndex).
 */
export function runBatchWith(
  executor: Executor,
  cfgs: SimConfig[],
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<SimResult[]> {
  const t0 = performance.now();
  const units: Unit[] = [];
  cfgs.forEach((cfg, cfgIndex) => {
    for (const v of variantsFor(cfg)) {
      units.push({
        cfgIndex, label: v.label, cfg, winRate: v.winRate,
        paths: new Array(cfg.paths),
        matrix: new Float32Array(cfg.paths * (cfg.days + 1)),
        chunksLeft: Math.ceil(cfg.paths / CHUNK_PATHS),
      });
    }
  });

  type Task = () => Promise<void>;
  const queue: Task[] = [];
  const totalPaths = units.reduce((s, u) => s + u.cfg.paths, 0);
  // bands work is weighted as 5% of a unit's paths so progress keeps moving at the end
  const totalWork = totalPaths * 1.05;
  let doneWork = 0;
  const inFlight = new Map<number, number>();
  let taskId = 0;

  const report = () => {
    if (!onProgress) return;
    let live = 0;
    for (const v of inFlight.values()) live += v;
    onProgress(Math.min(1, (doneWork + live) / totalWork));
  };

  for (const unit of units) {
    for (let start = 0; start < unit.cfg.paths; start += CHUNK_PATHS) {
      const end = Math.min(unit.cfg.paths, start + CHUNK_PATHS);
      queue.push(async () => {
        const id = taskId++;
        const out = await executor.run(
          { kind: 'chunk', cfg: unit.cfg, winRate: unit.winRate, start, end },
          (n) => { inFlight.set(id, n); report(); },
        );
        inFlight.delete(id);
        doneWork += end - start;
        for (let i = 0; i < out.paths.length; i++) unit.paths[start + i] = out.paths[i];
        unit.matrix.set(out.equity, start * (unit.cfg.days + 1));
        report();
        if (--unit.chunksLeft === 0) queue.push(() => finishUnit(unit));
      });
    }
  }

  const finishUnit = async (unit: Unit) => {
    const nPoints = unit.cfg.days + 1;
    const id = taskId++;
    const weight = unit.cfg.paths * 0.05;
    // progress for bands jobs counts columns done
    const bands = await executor.run({ kind: 'bands', matrix: unit.matrix, nPaths: unit.cfg.paths, nPoints }, (n) => {
      inFlight.set(id, (weight * n) / nPoints);
      report();
    });
    inFlight.delete(id);
    doneWork += weight;
    report();
    unit.result = { config: unit.cfg, paths: unit.paths, bands, durationMs: 0 };
  };

  return new Promise<SimResult[]>((resolve, reject) => {
    let settled = false;
    let running = 0;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      executor.cancel();
      reject(err);
    };
    const onAbort = () => fail(abortError());
    if (signal?.aborted) return fail(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });

    const pump = () => {
      if (settled) return;
      while (running < executor.size && queue.length > 0) {
        const task = queue.shift()!;
        running++;
        task().then(
          () => { running--; pump(); },
          (err) => fail(err),
        );
      }
      if (running === 0 && queue.length === 0) {
        settled = true;
        signal?.removeEventListener('abort', onAbort);
        const durationMs = performance.now() - t0;
        const results: SimResult[] = cfgs.map((_, i) => {
          const own = units.filter((u) => u.cfgIndex === i);
          const base = { ...own[0].result!, durationMs };
          if (own.length > 1) {
            base.variants = own.slice(1).map((u) => ({ label: u.label, result: { ...u.result!, durationMs } }));
          }
          return base;
        });
        onProgress?.(1);
        resolve(results);
      }
    };
    pump();
  });
}
