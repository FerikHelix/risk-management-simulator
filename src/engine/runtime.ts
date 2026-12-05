import type { ProgressFn, SimConfig, SimResult } from './types.ts';
import { runBatchWith, type Executor, type Job } from './scheduler.ts';
import { inlineExecutor } from './inline-executor.ts';

type Reply =
  | { id: number; type: 'progress'; n: number }
  | { id: number; type: 'done'; result: unknown }
  | { id: number; type: 'error'; message: string };

interface Pending {
  resolve: (v: any) => void;
  reject: (e: unknown) => void;
  onPaths: (n: number) => void;
  worker: Worker;
}

function defaultWorkerCount(): number {
  const hc = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
  return Math.min(4, Math.max(1, hc - 1));
}

/** Pool of module workers. Terminated on cancel and recreated on the next job. */
function workerExecutor(size: number): Executor {
  let workers: Worker[] = [];
  let idle: Worker[] = [];
  const waiting: Array<(w: Worker) => void> = [];
  const pending = new Map<number, Pending>();
  let nextId = 0;

  const spawn = () => {
    workers = Array.from({ length: size }, () => {
      const w = new Worker(new URL('../workers/sim.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<Reply>) => {
        const msg = e.data;
        const p = pending.get(msg.id);
        if (!p) return;
        if (msg.type === 'progress') return p.onPaths(msg.n);
        pending.delete(msg.id);
        release(p.worker);
        if (msg.type === 'done') p.resolve(msg.result);
        else p.reject(new Error(msg.message));
      };
      w.onerror = (e) => {
        for (const [id, p] of pending) {
          if (p.worker === w) {
            pending.delete(id);
            p.reject(new Error(e.message || 'Simulation worker failed'));
          }
        }
      };
      return w;
    });
    idle = [...workers];
  };

  const release = (w: Worker) => {
    const next = waiting.shift();
    if (next) next(w);
    else idle.push(w);
  };

  const acquire = (): Promise<Worker> => {
    if (workers.length === 0) spawn();
    const w = idle.pop();
    return w ? Promise.resolve(w) : new Promise((res) => waiting.push(res));
  };

  const run = async (job: Job, onPaths: (n: number) => void) => {
    const worker = await acquire();
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, onPaths, worker });
      const transfer = job.kind === 'bands' ? [job.matrix.buffer] : [];
      worker.postMessage({ id, job }, transfer);
    });
  };

  return {
    size,
    run: run as Executor['run'],
    cancel() {
      for (const w of workers) w.terminate();
      workers = [];
      idle = [];
      waiting.length = 0;
      pending.clear();
    },
  };
}

let executor: Executor | null = null;
let workerCount: number | null = null;
let active: AbortController | null = null;

function getExecutor(): Executor {
  if (!executor) {
    const size = workerCount ?? defaultWorkerCount();
    executor = typeof Worker !== 'undefined' ? workerExecutor(size) : inlineExecutor(size);
  }
  return executor;
}

/** Sets the worker count (tests and diagnostics). Takes effect on the next run. */
export function configureRuntime(opts: { workers?: number }): void {
  if (opts.workers !== undefined) {
    executor?.cancel();
    executor = null;
    workerCount = Math.max(1, Math.floor(opts.workers));
  }
}

/**
 * Runs several configs together. Starting a new run cancels the one in progress.
 * Rejects with a DOMException named 'AbortError' when cancelled.
 */
export async function runBatch(cfgs: SimConfig[], onProgress?: ProgressFn, signal?: AbortSignal): Promise<SimResult[]> {
  active?.abort();
  const controller = new AbortController();
  active = controller;
  const forward = () => controller.abort();
  signal?.addEventListener('abort', forward, { once: true });
  if (signal?.aborted) controller.abort();
  try {
    return await runBatchWith(getExecutor(), cfgs, onProgress, controller.signal);
  } finally {
    signal?.removeEventListener('abort', forward);
    if (active === controller) active = null;
  }
}

export async function runSimulation(cfg: SimConfig, onProgress?: ProgressFn, signal?: AbortSignal): Promise<SimResult> {
  const [r] = await runBatch([cfg], onProgress, signal);
  return r;
}
