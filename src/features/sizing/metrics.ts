import type { PathSummary, SimResult } from '../../engine/index.ts';
import type { MethodId } from './scenario.ts';

export interface MethodMetrics {
  id: MethodId;
  label: string;
  paths: number;
  medianEnd: number;
  p5End: number;
  medianMaxDd: number;
  /** Share of paths whose maximum drawdown reached the goal depth or deeper. */
  shareReachingDepth: number;
  ruinShare: number;
  streakMedian: number;
  streakP95: number;
  /** Realized risk / balance before the trade: lowest, median of per-path medians, highest. */
  realizedRisk: { min: number; median: number; max: number };
  tradesTaken: number;
  overRiskTrades: number;
  skippedTrades: number;
}

/** Percentile of an ascending array, linear interpolation between order statistics (type 7). */
export function percentileSorted(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

const sortedOf = (paths: PathSummary[], f: (p: PathSummary) => number) => Float64Array.from(paths, f).sort();

/** Tolerance so a drawdown of exactly the goal depth counts despite floating-point error. */
const DEPTH_EPS = 1e-9;

export function reachesDepth(p: PathSummary, depth: number): boolean {
  return p.maxDdPct >= depth - DEPTH_EPS;
}

export function shareReaching(paths: PathSummary[], depth: number): number {
  if (paths.length === 0) return 0;
  let n = 0;
  for (const p of paths) if (reachesDepth(p, depth)) n++;
  return n / paths.length;
}

export function computeMetrics(id: MethodId, label: string, r: SimResult, depth: number): MethodMetrics {
  const paths = r.paths;
  const ends = sortedOf(paths, (p) => p.finalBalance);
  const dds = sortedOf(paths, (p) => p.maxDdPct);
  const streaks = sortedOf(paths, (p) => p.longestLosingStreak);
  const traded = paths.filter((p) => p.tradesTaken > 0);
  const medians = sortedOf(traded, (p) => p.realizedRiskPct.median);
  let min = Infinity;
  let max = -Infinity;
  let ruined = 0;
  let taken = 0;
  let over = 0;
  let skipped = 0;
  for (const p of paths) {
    if (p.tradesTaken > 0) {
      min = Math.min(min, p.realizedRiskPct.min);
      max = Math.max(max, p.realizedRiskPct.max);
    }
    if (p.events.some((e) => e.type === 'ruin')) ruined++;
    taken += p.tradesTaken;
    over += p.overRiskTrades;
    skipped += p.tradesSkipped;
  }
  return {
    id,
    label,
    paths: paths.length,
    medianEnd: percentileSorted(ends, 0.5),
    p5End: percentileSorted(ends, 0.05),
    medianMaxDd: percentileSorted(dds, 0.5),
    shareReachingDepth: shareReaching(paths, depth),
    ruinShare: paths.length ? ruined / paths.length : 0,
    streakMedian: percentileSorted(streaks, 0.5),
    streakP95: percentileSorted(streaks, 0.95),
    realizedRisk: traded.length
      ? { min, median: percentileSorted(medians, 0.5), max }
      : { min: 0, median: 0, max: 0 },
    tradesTaken: taken,
    overRiskTrades: over,
    skippedTrades: skipped,
  };
}
