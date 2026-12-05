import type { SimConfig, SimResult } from '../../engine/index.ts';
import { METHODS, enabledMethods, toSimConfig } from './methods.ts';
import { shareReaching } from './metrics.ts';
import { meetsGoal } from './rank.ts';
import type { MethodId, SizingScenario } from './scenario.ts';

/** 0.25% to 3.00% in 0.25-point steps. */
export const SWEEP_LEVELS: readonly number[] = Array.from({ length: 12 }, (_, i) => Number(((i + 1) * 0.0025).toFixed(4)));
export const SWEEP_PATHS = 2_000;

export interface SweepPlan {
  configs: SimConfig[];
  /** configs[k] is method index[k].id at risk index[k].level. */
  index: { id: MethodId; level: number }[];
}

/** One config per enabled method and risk level, all with the scenario's seed, for a single runBatch. */
export function planSweep(s: SizingScenario, paths = SWEEP_PATHS): SweepPlan {
  const configs: SimConfig[] = [];
  const index: SweepPlan['index'] = [];
  for (const id of enabledMethods(s)) {
    for (const level of SWEEP_LEVELS) {
      configs.push(toSimConfig(s, id, { riskPct: level, match: true, paths, stress: false }));
      index.push({ id, level });
    }
  }
  return { configs, index };
}

export interface SweepLine {
  id: MethodId;
  label: string;
  slot: number;
  /** Share of paths reaching the drawdown depth at each level in SWEEP_LEVELS. */
  shares: number[];
  /** Highest level meeting the limit, or null when none does. */
  highestSafe: number | null;
}

export interface SweepResult {
  lines: SweepLine[];
  paths: number;
  depth: number;
  maxShare: number;
}

export function summarizeSweep(s: SizingScenario, plan: SweepPlan, results: SimResult[]): SweepResult {
  const byMethod = new Map<MethodId, SweepLine>();
  plan.index.forEach(({ id, level }, k) => {
    let line = byMethod.get(id);
    if (!line) {
      line = { id, label: METHODS[id].label, slot: METHODS[id].slot, shares: [], highestSafe: null };
      byMethod.set(id, line);
    }
    const share = shareReaching(results[k].paths, s.goal.depth);
    line.shares.push(share);
    if (meetsGoal({ shareReachingDepth: share }, s.goal)) line.highestSafe = Math.max(line.highestSafe ?? 0, level);
  });
  return { lines: [...byMethod.values()], paths: plan.configs[0]?.paths ?? 0, depth: s.goal.depth, maxShare: s.goal.maxShare };
}
