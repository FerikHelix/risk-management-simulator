import type { SimResult } from '../../engine/index.ts';
import { EV } from './rules/rulesets.ts';

/** How one evaluation attempt at one phase ended. 0 is a pass; the rest are the single recorded cause. */
export const CAUSES = ['pass', 'daily', 'max', 'both', 'time', 'unfinished'] as const;
export type Cause = (typeof CAUSES)[number];
export const FAIL_CAUSES = CAUSES.slice(1) as Exclude<Cause, 'pass'>[];

const CAUSE_OF: Record<string, number> = {
  [EV.pass]: 0,
  [EV.daily]: 1,
  [EV.max]: 2,
  [EV.both]: 3,
  [EV.time]: 4,
};
const UNFINISHED = 5;

export interface PhaseOutcomes {
  n: number;
  /** CAUSES index per path. */
  cause: Uint8Array;
  /** Days the attempt used: up to and including the pass or breach day, or the whole run. */
  days: Uint16Array;
  /** Balance bands of the run, for the fan chart. */
  result: SimResult;
}

export interface FundedOutcomes {
  n: number;
  /** Total paid to the trader over the horizon. */
  trader: Float64Array;
  /** Day of the first payout (1-based), or 0 when there was none. */
  firstPayoutDay: Uint16Array;
  payouts: Uint16Array;
  /** 1 when the funded account breached within the horizon. */
  lost: Uint8Array;
  result: SimResult;
}

export function phaseOutcomes(r: SimResult): PhaseOutcomes {
  const n = r.paths.length;
  const cause = new Uint8Array(n);
  const days = new Uint16Array(n);
  r.paths.forEach((p, i) => {
    let last: (typeof p.events)[number] | undefined;
    for (const e of p.events) if (e.terminal) last = e;
    if (last && last.type in CAUSE_OF) {
      cause[i] = CAUSE_OF[last.type];
      days[i] = last.day + 1;
    } else {
      cause[i] = UNFINISHED;
      days[i] = r.config.days;
    }
  });
  return { n, cause, days, result: r };
}

export function fundedOutcomes(r: SimResult): FundedOutcomes {
  const n = r.paths.length;
  const trader = new Float64Array(n);
  const firstPayoutDay = new Uint16Array(n);
  const payouts = new Uint16Array(n);
  const lost = new Uint8Array(n);
  r.paths.forEach((p, i) => {
    for (const e of p.events) {
      if (e.type === EV.payout) {
        trader[i] += e.data?.trader ?? 0;
        if (payouts[i] === 0) firstPayoutDay[i] = e.day + 1;
        payouts[i]++;
      } else if (e.terminal) {
        lost[i] = 1;
      }
    }
  });
  return { n, trader, firstPayoutDay, payouts, lost, result: r };
}
