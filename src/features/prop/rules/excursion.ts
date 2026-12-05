import type { TradeRecord } from '../../../engine/index.ts';
import type { Measure } from './daily.ts';

/**
 * Excursions (design D3). One draw from the aux stream per trade, always, so a given draw means the same
 * thing whichever drawdown style is in use, and the outcome stream is never touched.
 * - loss: favourable move first, U(0, 2 × avgLoserMfeR) in R.
 * - win: adverse move first, U(0, 2 × avgWinnerMaeR) in R.
 */
export interface ExcursionConfig {
  /** Average favourable move of a losing trade before it hits the stop, in R. Default 0.3. */
  loserMfeR: number;
  /** Average adverse move of a winning trade before it closes, in R. Default 0.4. */
  winnerMaeR: number;
}

export const DEFAULT_EXCURSIONS: ExcursionConfig = { loserMfeR: 0.3, winnerMaeR: 0.4 };

/** Excursion in R for this trade from one uniform draw u in [0, 1). */
export function excursionR(u: number, outcome: TradeRecord['outcome'], cfg: ExcursionConfig): number {
  if (outcome === 'loss') return u * 2 * cfg.loserMfeR;
  if (outcome === 'win') return u * 2 * cfg.winnerMaeR;
  return 0;
}

export interface Extremes {
  /** Highest equity during the trade, close included. Drives intraday trailing. */
  high: number;
  /** Lowest equity during the trade that the limits are checked against. */
  low: number;
}

/**
 * Highest and lowest equity of a closed trade. Within a trade the excursion comes first, then the close.
 * With the balance measure, only the close counts for the low.
 */
export function tradeExtremes(t: TradeRecord, excR: number, measure: Measure): Extremes {
  const before = t.balanceBefore;
  const after = before + t.pnl;
  const move = excR * t.riskRealized;
  if (t.outcome === 'loss') return { high: Math.max(after, before + move), low: after };
  if (t.outcome === 'win') return { high: after, low: measure === 'equity' ? Math.min(after, before - move) : after };
  return { high: Math.max(before, after), low: after };
}
