import { breakingLabel, leaderHeadline, noMethodMeets, stressChanges, stressNone, stressSame } from './copy.ts';
import type { MethodMetrics } from './metrics.ts';
import type { Goal } from './scenario.ts';

const SHARE_EPS = 1e-9;

export function meetsGoal(m: Pick<MethodMetrics, 'shareReachingDepth'>, goal: Goal): boolean {
  return m.shareReachingDepth <= goal.maxShare + SHARE_EPS;
}

export interface RankedRow {
  metrics: MethodMetrics;
  meets: boolean;
  /** 1-based position among methods that meet the limit; null for methods that break it. */
  position: number | null;
  /** "Breaks drawdown limit (x% of paths)" for methods that break it. */
  mark: string | null;
}

export interface Ranking {
  /** Methods meeting the limit by median ending balance, then those breaking it. */
  rows: RankedRow[];
  leader: MethodMetrics | null;
  noneMeets: boolean;
  headline: string;
}

/** Ranks methods by median ending balance among those meeting the drawdown limit; the rest follow, marked. */
export function rank(metrics: MethodMetrics[], goal: Goal, riskPct: number): Ranking {
  const order = new Map(metrics.map((m, i) => [m.id, i]));
  const meets = metrics
    .filter((m) => meetsGoal(m, goal))
    .sort((a, b) => b.medianEnd - a.medianEnd || a.shareReachingDepth - b.shareReachingDepth || order.get(a.id)! - order.get(b.id)!);
  const breaks = metrics
    .filter((m) => !meetsGoal(m, goal))
    .sort((a, b) => a.shareReachingDepth - b.shareReachingDepth || b.medianEnd - a.medianEnd || order.get(a.id)! - order.get(b.id)!);
  const rows: RankedRow[] = [
    ...meets.map((m, i) => ({ metrics: m, meets: true, position: i + 1, mark: null })),
    ...breaks.map((m) => ({ metrics: m, meets: false, position: null, mark: breakingLabel(m.shareReachingDepth) })),
  ];
  const leader = meets[0] ?? null;
  const noneMeets = metrics.length > 0 && meets.length === 0;
  const headline = leader
    ? leaderHeadline(leader.label, leader.medianEnd, leader.shareReachingDepth, goal.depth)
    : noneMeets
      ? noMethodMeets(riskPct)
      : '';
  return { rows, leader, noneMeets, headline };
}

export interface StressCase {
  label: string;
  winRate: number;
  ranking: Ranking;
}

export interface StressSummary {
  leaders: { winRate: number; label: string | null; id: string | null }[];
  same: boolean;
  message: string;
}

/** Says whether the top method is the same at the base win rate and at −5 and +5 points. */
export function stressSummary(cases: StressCase[]): StressSummary {
  const leaders = [...cases]
    .sort((a, b) => a.winRate - b.winRate)
    .map((c) => ({ winRate: c.winRate, label: c.ranking.leader?.label ?? null, id: c.ranking.leader?.id ?? null }));
  const same = leaders.every((l) => l.id === leaders[0].id);
  const message = same
    ? leaders[0].label
      ? stressSame(leaders[0].label)
      : stressNone()
    : stressChanges(leaders);
  return { leaders, same, message };
}
