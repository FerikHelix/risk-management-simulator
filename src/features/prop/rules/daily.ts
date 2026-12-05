/**
 * Daily loss limit and the trader's own daily stop (design D2). Pure.
 *
 * The daily breach level is the day's starting balance minus the daily amount. The amount is a share of
 * either the initial balance or the day's starting balance. A breach happens when the day's low equity
 * reaches or falls below the level; with the balance measure only closed trades count.
 */
export type DailyBasis = 'initial' | 'dayStart';
export type Measure = 'equity' | 'balance';

export interface DailyConfig {
  /** Share of the basis, e.g. 0.05. */
  pct: number;
  basis: DailyBasis;
  initial: number;
}

export function dailyAmount(cfg: DailyConfig, dayStartBalance: number): number {
  return cfg.pct * (cfg.basis === 'initial' ? cfg.initial : dayStartBalance);
}

export function dailyBreachLevel(cfg: DailyConfig | null, dayStartBalance: number): number | null {
  return cfg ? dayStartBalance - dailyAmount(cfg, dayStartBalance) : null;
}

/** True once the realized loss today has reached the trader's own stop (an amount in currency). */
export function dailyStopHit(stop: number | null, dayStartBalance: number, balance: number): boolean {
  return stop !== null && dayStartBalance - balance >= stop - 1e-7;
}
