import { CAUSES, FAIL_CAUSES, type Cause, type FundedOutcomes, type PhaseOutcomes } from './outcomes.ts';

/**
 * Pure combination of separately simulated phases and funded stage (design D1). Phases and the funded
 * stage each start on a fresh balance, so their outcomes are independent given the risk levels.
 */

/** Seeded uniform [0, 1) generator for resampling (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Money {
  fee: number;
  refund: boolean;
  attempts: number;
}

export interface CellNumbers {
  /** Pass chance per attempt, all phases. */
  P: number;
  /** Chance of being funded within the attempt limit. */
  funded: number;
  expectedAttempts: number;
  expectedFees: number;
  expectedRefund: number;
  expectedPayouts: number;
  /** Chance a trader receives at least one payout. */
  anyPayout: number;
  net: number;
}

/**
 * E[net] = P_f · E[payout | f] − fee · E[attempts] + refund · fee · P_f · q1(f), with
 * P_f = 1 − (1 − P)^N and E[attempts] = (1 − (1 − P)^N) / P (N when P = 0).
 */
export function cellNumbers(P: number, payoutIfFunded: number, q1: number, m: Money): CellNumbers {
  const N = m.attempts;
  const funded = 1 - (1 - P) ** N;
  const expectedAttempts = P > 0 ? funded / P : N;
  const expectedFees = m.fee * expectedAttempts;
  const expectedRefund = m.refund ? m.fee * funded * q1 : 0;
  const expectedPayouts = funded * payoutIfFunded;
  return {
    P, funded, expectedAttempts, expectedFees, expectedRefund, expectedPayouts,
    anyPayout: funded * q1,
    net: expectedPayouts - expectedFees + expectedRefund,
  };
}

export interface PhaseStats {
  pass: number;
  /** Share of attempts ending in each way, summing to 1. */
  shares: Record<Cause, number>;
  /** Days-to-pass distribution among passes: pmf[d] for d days. */
  passDays: Float64Array;
}

export function phaseStats(o: PhaseOutcomes, idx?: ArrayLike<number>): PhaseStats {
  const counts = new Array(CAUSES.length).fill(0);
  let maxDay = 0;
  const m = idx ? idx.length : o.n;
  for (let t = 0; t < m; t++) {
    const i = idx ? idx[t] : t;
    counts[o.cause[i]]++;
    if (o.cause[i] === 0 && o.days[i] > maxDay) maxDay = o.days[i];
  }
  const passDays = new Float64Array(maxDay + 1);
  if (counts[0] > 0) {
    for (let t = 0; t < m; t++) {
      const i = idx ? idx[t] : t;
      if (o.cause[i] === 0) passDays[o.days[i]] += 1 / counts[0];
    }
  }
  const shares = Object.fromEntries(CAUSES.map((c, k) => [c, m ? counts[k] / m : 0])) as Record<Cause, number>;
  return { pass: shares.pass, shares, passDays };
}

/** Ways one attempt ends: phase 1 causes, plus p1 × phase 2 causes; pass = product of phase passes. */
export function attemptShares(phases: PhaseStats[]): Record<Cause, number> {
  const out = Object.fromEntries(CAUSES.map((c) => [c, 0])) as Record<Cause, number>;
  let reach = 1;
  for (const ph of phases) {
    for (const c of FAIL_CAUSES) out[c] += reach * ph.shares[c];
    reach *= ph.pass;
  }
  out.pass = reach;
  return out;
}

/** Distribution of total days to pass all phases, given a pass: the convolution of the per-phase pmfs. */
export function convolve(pmfs: Float64Array[]): Float64Array {
  let acc: Float64Array = Float64Array.of(1);
  for (const p of pmfs) {
    const out = new Float64Array(acc.length + p.length - 1);
    for (let a = 0; a < acc.length; a++) {
      if (acc[a] === 0) continue;
      for (let b = 0; b < p.length; b++) out[a + b] += acc[a] * p[b];
    }
    acc = out;
  }
  return acc;
}

/** Smallest d with P(days ≤ d) ≥ q; null for an empty distribution. */
export function pmfQuantile(pmf: Float64Array, q: number): number | null {
  let total = 0;
  for (const x of pmf) total += x;
  if (total <= 0) return null;
  let cum = 0;
  for (let d = 0; d < pmf.length; d++) {
    cum += pmf[d] / total;
    if (cum >= q - 1e-12) return d;
  }
  return pmf.length - 1;
}

export interface FundedStats {
  /** Mean total trader payout per funded account (0 for accounts with none). */
  payoutIfFunded: number;
  /** Share of funded accounts with at least one payout. */
  q1: number;
  /** Share of funded accounts breached within the horizon. */
  lost: number;
}

export function fundedStats(o: FundedOutcomes, idx?: ArrayLike<number>): FundedStats {
  const m = idx ? idx.length : o.n;
  let sum = 0;
  let any = 0;
  let lost = 0;
  for (let t = 0; t < m; t++) {
    const i = idx ? idx[t] : t;
    sum += o.trader[i];
    if (o.payouts[i] > 0) any++;
    lost += o.lost[i];
  }
  return m ? { payoutIfFunded: sum / m, q1: any / m, lost: lost / m } : { payoutIfFunded: 0, q1: 0, lost: 0 };
}

/**
 * Days from the first evaluation start to the first payout, by resampling simulated paths (design D1):
 * failed attempts add their days, then the days to pass, then the funded days to the first payout.
 * Traders who never reach a payout are left out. Returns the sorted samples.
 */
export function daysToFirstPayout(phases: PhaseOutcomes[], fundedO: FundedOutcomes, attempts: number, seed: number, draws = 20_000): Float64Array {
  const rnd = seededRandom(seed ^ 0x5eed);
  const pick = (n: number) => Math.min(n - 1, Math.floor(rnd() * n));
  const out: number[] = [];
  for (let d = 0; d < draws; d++) {
    let total = 0;
    for (let a = 0; a < attempts; a++) {
      let passed = true;
      for (const ph of phases) {
        const i = pick(ph.n);
        total += ph.days[i];
        if (ph.cause[i] !== 0) {
          passed = false;
          break;
        }
      }
      if (!passed) continue;
      const f = pick(fundedO.n);
      if (fundedO.payouts[f] > 0) out.push(total + fundedO.firstPayoutDay[f]);
      break;
    }
  }
  return Float64Array.from(out).sort();
}
