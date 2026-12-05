/**
 * Maximum-loss breach level for the four drawdown styles (design D2). Pure: no engine imports, so the
 * rulesets in the worker and the unit tests share it.
 *
 * - static: start - amount, never moves.
 * - eod: highest end-of-day balance - amount, updated only at day end.
 * - intraday: highest equity reached (including a losing trade's favourable move) - amount.
 * - either trailing style with `lockLevel`: trails until it reaches the lock level, then stays there.
 */
export type DrawdownStyle = 'static' | 'eod' | 'intraday';

export interface DrawdownConfig {
  style: DrawdownStyle;
  /** Maximum loss in currency. */
  amount: number;
  start: number;
  /** Trailing styles only: the level where trailing stops. null means it never locks. */
  lockLevel: number | null;
}

export interface DrawdownState {
  cfg: DrawdownConfig;
  /** Highest balance (eod) or equity (intraday) seen so far. */
  high: number;
  /** Set by lockNow(): the level is frozen here from then on. */
  frozen: number | null;
}

export function createDrawdown(cfg: DrawdownConfig): DrawdownState {
  return { cfg, high: cfg.start, frozen: null };
}

export function breachLevel(s: DrawdownState): number {
  if (s.frozen !== null) return s.frozen;
  const { style, amount, start, lockLevel } = s.cfg;
  if (style === 'static') return start - amount;
  const trailing = s.high - amount;
  return lockLevel === null ? trailing : Math.min(trailing, lockLevel);
}

/** Equity high during a trade, including the close. Moves only the intraday style. */
export function onEquityHigh(s: DrawdownState, equity: number): void {
  if (s.cfg.style === 'intraday' && equity > s.high) s.high = equity;
}

/** Balance at the end of a trading day. Moves only the end-of-day style. */
export function onDayEnd(s: DrawdownState, balance: number): void {
  if (s.cfg.style === 'eod' && balance > s.high) s.high = balance;
}

/** Freezes the level where it is now (funded option: lock after the first payout). */
export function lockNow(s: DrawdownState): void {
  if (s.cfg.style !== 'static' && s.frozen === null) s.frozen = breachLevel(s);
}
