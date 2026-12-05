import type { SimResult } from '../../engine/index.ts';
import type { RunSummary } from '../../lib/storage/index.ts';
import { METHODS } from './methods.ts';
import { computeMetrics, type MethodMetrics } from './metrics.ts';
import { rank, stressSummary, type Ranking, type StressCase, type StressSummary } from './rank.ts';
import type { Goal, MethodId, SizingScenario } from './scenario.ts';

export const STRESS_STEP = 0.05;

export interface MethodRun {
  id: MethodId;
  label: string;
  slot: number;
  result: SimResult;
  metrics: MethodMetrics;
}

export interface Analysis {
  riskPct: number;
  goal: Goal;
  runs: MethodRun[];
  ranking: Ranking;
  stress: { cases: StressCase[]; summary: StressSummary } | null;
}

/** Turns one runBatch result (one SimResult per enabled method, same order) into metrics and rankings. */
export function analyze(s: SizingScenario, ids: MethodId[], results: SimResult[]): Analysis {
  const depth = s.goal.depth;
  const runs = ids.map((id, i) => ({
    id,
    label: METHODS[id].label,
    slot: METHODS[id].slot,
    result: results[i],
    metrics: computeMetrics(id, METHODS[id].label, results[i], depth),
  }));
  const ranking = rank(runs.map((r) => r.metrics), s.goal, s.riskPct);

  let stress: Analysis['stress'] = null;
  if (runs.length > 0 && runs.every((r) => (r.result.variants?.length ?? 0) >= 2)) {
    const maxWin = 1 - s.edge.breakevenRate;
    const clampWin = (w: number) => Math.min(maxWin, Math.max(0, w));
    const base = clampWin(s.edge.winRate);
    const variantCase = (k: number, winRate: number): StressCase => {
      const metrics = runs.map((r) => computeMetrics(r.id, r.label, r.result.variants![k].result, depth));
      return { label: runs[0].result.variants![k].label, winRate, ranking: rank(metrics, s.goal, s.riskPct) };
    };
    const cases: StressCase[] = [
      variantCase(0, clampWin(s.edge.winRate - STRESS_STEP)),
      { label: 'Base', winRate: base, ranking },
      variantCase(1, clampWin(s.edge.winRate + STRESS_STEP)),
    ];
    stress = { cases, summary: stressSummary(cases) };
  }
  return { riskPct: s.riskPct, goal: s.goal, runs, ranking, stress };
}

/** What a saved scenario remembers about its last run: the ranking and each method's median ending balance. */
export function runSummary(a: Analysis, at = new Date().toISOString()): RunSummary {
  const metrics: RunSummary['metrics'] = {
    headline: a.ranking.headline,
    ranking: a.ranking.rows.map((r) => r.metrics.label + (r.meets ? '' : ' (breaks limit)')).join(' > '),
  };
  for (const r of a.runs) metrics[`median ${r.label}`] = Math.round(r.metrics.medianEnd);
  return { at, metrics };
}
