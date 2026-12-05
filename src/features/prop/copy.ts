// Every sentence the prop tool shows about its results. Checked by the copy linter (docs/writing.md).
import { money } from '../../lib/format.ts';
import type { Cause } from './outcomes.ts';

/** Risk as a percent with at least one decimal: 0.01 → "1.0%", 0.0025 → "0.25%". */
export function riskPct(r: number): string {
  const v = Number((r * 100).toFixed(2));
  return `${Number.isInteger(v * 10) ? v.toFixed(1) : String(v)}%`;
}

/** Share as a whole percent: 0.583 → "58%". */
export function share0(v: number): string {
  return `${Math.round(v * 100)}%`;
}

export function attemptsText(n: number): string {
  return n === 1 ? '1 attempt' : `${n} attempts`;
}

export function recommendation(evalRisk: number, fundedRisk: number, net: number, funded: number, attempts: number): string {
  return `Best expected result: ${riskPct(evalRisk)} risk in the evaluation, ${riskPct(fundedRisk)} when funded. Expected net ${money(net)} per trader; ${share0(funded)} get funded within ${attemptsText(attempts)}.`;
}

export const NEGATIVE_EDGE =
  'This edge loses money on average after costs. Higher risk can raise your pass chance, but every pass is paid for by more failed fees.';

export function noProfitableLevel(topNet: number): string {
  return `No risk level is profitable under these assumptions. The least bad pair still loses ${money(-topNet)} per trader on average.`;
}

export const TIES_NOTE = 'Outlined cells are within the margin of error of the best one, so treat them as equally good.';

export const CAUSE_LABEL: Record<Cause, string> = {
  pass: 'Passed',
  daily: 'Daily loss limit',
  max: 'Maximum loss',
  both: 'Daily and maximum loss on the same trade',
  time: 'Time limit',
  unfinished: 'Still trading after 120 days',
};

export const EXPLAIN = {
  net: 'Expected payouts to the trader, minus expected evaluation fees, plus any expected refund. Averaged over every trader who starts, funded or not.',
  funded: 'Share of traders who pass every phase within the attempt limit.',
  attempts: 'How many evaluations a trader buys on average, counting failed ones.',
  anyPayout: 'Share of traders who start an evaluation and end up receiving at least one payout.',
  firstPayout: 'Half of the traders who reach a payout get their first one within this many trading days of starting the first evaluation.',
  lost: 'Share of funded accounts that breach a limit within the funded horizon.',
  pass: 'Chance of passing every phase in a single attempt. The range is the 95% margin of error.',
  daysToPass: 'Trading days to pass every phase, among attempts that pass: median and 90th percentile.',
  payoutIfFunded: 'Average total paid to the trader over the funded horizon, per funded account.',
  q1: 'Share of funded accounts that receive at least one payout before the horizon ends or a breach.',
  excursionLoser:
    'How far a losing trade moves in your favour before it hits the stop, on average. Trailing intraday limits rise with it.',
  excursionWinner:
    'How far a winning trade moves against you before it closes, on average. Equity-based limits count it.',
} as const;
