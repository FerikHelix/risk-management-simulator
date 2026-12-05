// Every sentence the sizing tool shows about its results. Checked by the copy linter (docs/writing.md).
import { count, money } from '../../lib/format.ts';

/** Percent with up to `digits` decimals and no trailing zeros: 0.09 → "9%", 0.094 → "9.4%", 0.0125 → "1.25%". */
export function pctTrim(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '–';
  return `${Number((v * 100).toFixed(digits))}%`;
}

export const EXPLAIN = {
  medianEnd: 'Half of the simulated paths ended above this balance, half below.',
  p5End: 'One path in twenty ended at or below this balance.',
  medianMaxDd: 'The deepest fall from a high point on a typical path.',
  shareReachingDepth:
    'Share of paths that fell this far from a high point at least once. Results within about 1 point of your limit can flip with a different seed.',
  ruinShare: 'Share of simulated paths where the balance fell to your ruin level.',
  streak: 'The longest run of losing trades in a row: on a typical path, and on the worst one in twenty.',
  realizedRisk:
    'What a trade actually risked as a share of the balance at the time, after lot rounding and stop distance.',
  overRisk: 'Trades where lot rounding or the minimum lot made the risk more than 10% above target.',
  skipped: 'Trades not taken because the size came out below the minimum lot.',
  matchStart:
    'Sets every method to the same dollar risk on the first trade, so the comparison measures how each one behaves. Fixed lot is matched at the middle of your stop range.',
  highestSafe: 'The highest risk on a 0.25% grid where the share of paths reaching your drawdown depth stays within your limit.',
} as const;

export const NEGATIVE_EDGE =
  'This edge loses money on average after costs. Sizing changes how fast the account shrinks, not whether it does.';

export const NO_SAFE_LEVEL = 'none below 0.25%';

export function breakingLabel(share: number): string {
  return `Breaks drawdown limit (${pctTrim(share, 1)} of paths)`;
}

export function noMethodMeets(riskPct: number): string {
  return `No method meets your drawdown limit at ${pctTrim(riskPct)} risk. Lower the risk or loosen the limit.`;
}

export function leaderHeadline(label: string, medianEnd: number, share: number, depth: number): string {
  return `${label} leads: median ${money(medianEnd)}, ${pctTrim(share, 1)} of paths hit a ${pctTrim(depth)} drawdown.`;
}

export function limitText(depth: number, maxShare: number): string {
  return `Limit: a ${pctTrim(depth)} drawdown in at most ${pctTrim(maxShare, 1)} of paths.`;
}

export function stressSame(label: string): string {
  return `${label} leads at all three win rates, so the ranking holds if your win rate is 5 points off.`;
}

export function stressNone(): string {
  return 'No method meets your drawdown limit at any of the three win rates.';
}

export function stressChanges(leaders: { winRate: number; label: string | null }[]): string {
  const parts = leaders.map((l) => `${l.label ?? 'no method'} at ${pctTrim(l.winRate, 1)}`);
  return `The leader changes with the win rate: ${parts.join(', ')}. The ranking depends on the edge being accurate.`;
}

export function sweepNote(paths: number): string {
  return `Each level sets every method to the same first-trade risk. The sweep uses ${count(paths)} paths per level.`;
}
