import type { SimConfig } from './types.ts';
import { clampWinRate } from './outcomes.ts';
import { withEdgeDefaults } from './defaults.ts';

export interface Variant {
  label: string;
  winRate: number;
}

export const STRESS_STEP = 0.05;

/** The base run first, then the stress-test variants when enabled. Same seed for all. */
export function variantsFor(cfg: SimConfig): Variant[] {
  const edge = withEdgeDefaults(cfg.edge);
  const base: Variant = { label: 'Base', winRate: clampWinRate(edge.winRate, edge.breakevenRate) };
  if (!cfg.stressTest) return [base];
  return [
    base,
    { label: 'Win rate −5 pts', winRate: clampWinRate(edge.winRate - STRESS_STEP, edge.breakevenRate) },
    { label: 'Win rate +5 pts', winRate: clampWinRate(edge.winRate + STRESS_STEP, edge.breakevenRate) },
  ];
}
