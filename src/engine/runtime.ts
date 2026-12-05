// Stub runtime: returns correctly shaped results so feature work can start before the engine lands.
// Replaced by the worker-backed runtime in task group 3.
import type { Bands, PathSummary, ProgressFn, SimConfig, SimResult } from './types.ts';

function fakeResult(cfg: SimConfig): SimResult {
  const n = cfg.days + 1;
  const band = (k: number) => Float32Array.from({ length: n }, (_, i) => cfg.startBalance * (1 + k * i * 0.001));
  const bands: Bands = { p5: band(-2), p25: band(-1), p50: band(0), p75: band(1), p95: band(2) };
  const path: PathSummary = {
    finalBalance: cfg.startBalance,
    maxDdAbs: 0,
    maxDdPct: 0,
    longestLosingStreak: 0,
    tradesTaken: 0,
    tradesSkipped: 0,
    overRiskTrades: 0,
    underRiskTrades: 0,
    realizedRiskPct: { min: 0, median: 0, max: 0 },
    events: [],
  };
  return { config: cfg, paths: Array.from({ length: cfg.paths }, () => ({ ...path })), bands, durationMs: 0 };
}

export async function runBatch(cfgs: SimConfig[], onProgress?: ProgressFn, signal?: AbortSignal): Promise<SimResult[]> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  onProgress?.(1);
  return cfgs.map(fakeResult);
}

export async function runSimulation(cfg: SimConfig, onProgress?: ProgressFn, signal?: AbortSignal): Promise<SimResult> {
  const [r] = await runBatch([cfg], onProgress, signal);
  return r;
}
