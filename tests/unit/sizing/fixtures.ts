import type { Bands, PathSummary, SimResult } from '../../../src/engine/types.ts';
import { toSimConfig } from '../../../src/features/sizing/methods.ts';
import { defaultScenario } from '../../../src/features/sizing/scenario.ts';
import type { MethodMetrics } from '../../../src/features/sizing/metrics.ts';
import type { MethodId } from '../../../src/features/sizing/scenario.ts';

export function path(over: Partial<PathSummary> = {}): PathSummary {
  return {
    finalBalance: 10_000,
    maxDdAbs: 0,
    maxDdPct: 0,
    longestLosingStreak: 0,
    tradesTaken: 10,
    tradesSkipped: 0,
    overRiskTrades: 0,
    underRiskTrades: 0,
    realizedRiskPct: { min: 0.01, median: 0.01, max: 0.01 },
    events: [],
    ...over,
  };
}

const flat = (n: number): Bands => {
  const a = new Float32Array(n).fill(10_000);
  return { p5: a, p25: a, p50: a, p75: a, p95: a };
};

export function result(paths: PathSummary[], variants?: SimResult['variants']): SimResult {
  return { config: toSimConfig(defaultScenario(), 'pctBalance'), paths, bands: flat(3), durationMs: 1, variants };
}

/** Metrics with only the fields ranking reads set to something meaningful. */
export function metrics(id: MethodId, label: string, medianEnd: number, shareReachingDepth: number): MethodMetrics {
  return {
    id, label, paths: 100, medianEnd, p5End: 0, medianMaxDd: 0, shareReachingDepth, ruinShare: 0,
    streakMedian: 0, streakP95: 0, realizedRisk: { min: 0, median: 0, max: 0 }, tradesTaken: 0, overRiskTrades: 0, skippedTrades: 0,
  };
}
