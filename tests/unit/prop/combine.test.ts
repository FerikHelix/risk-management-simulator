import { describe, expect, it } from 'vitest';
import type { PathSummary, RecordedEvent, SimResult } from '../../../src/engine/types.ts';
import { targetRisk } from '../../../src/engine/sizing.ts';
import { DEFAULT_INSTRUMENT } from '../../../src/engine/defaults.ts';
import { runBatchWith } from '../../../src/engine/scheduler.ts';
import { inlineExecutor } from '../../../src/engine/inline-executor.ts';
import {
  attemptShares, cellNumbers, convolve, daysToFirstPayout, phaseStats, pmfQuantile,
} from '../../../src/features/prop/combine.ts';
import { fundedConfig, phaseConfig, planGrid, toSizing } from '../../../src/features/prop/configs.ts';
import { buildGrid } from '../../../src/features/prop/grid.ts';
import { CAUSES, fundedOutcomes, phaseOutcomes } from '../../../src/features/prop/outcomes.ts';
import { EV } from '../../../src/features/prop/rules/rulesets.ts';
import { defaultScenario } from '../../../src/features/prop/templates.ts';
import { acct } from './helpers.ts';

const money = { fee: 500, refund: true, attempts: 3 };

describe('expected net result', () => {
  it('P = 0: never funded, every attempt paid', () => {
    const c = cellNumbers(0, 9_000, 0.8, money);
    expect(c).toMatchObject({ funded: 0, expectedAttempts: 3, expectedFees: 1_500, expectedRefund: 0, net: -1_500 });
  });

  it('P = 1: funded on the first attempt, fee refunded with the first payout', () => {
    const c = cellNumbers(1, 9_000, 0.8, money);
    expect(c).toMatchObject({ funded: 1, expectedAttempts: 1, expectedFees: 500, expectedRefund: 400, anyPayout: 0.8 });
    expect(c.net).toBeCloseTo(9_000 - 500 + 400, 9);
  });

  it('N = 1: one attempt only', () => {
    const c = cellNumbers(0.3, 5_000, 0.5, { ...money, attempts: 1 });
    expect(c.funded).toBeCloseTo(0.3, 12);
    expect(c.expectedAttempts).toBeCloseTo(1, 12);
    expect(c.net).toBeCloseTo(0.3 * 5_000 - 500 + 500 * 0.3 * 0.5, 9);
  });

  it('matches a brute-force walk over attempts, where failing once then passing pays $1,000 and gets $500 back', () => {
    const P = 0.4;
    const q1 = 0.7;
    const payout = 6_000;
    let fees = 0;
    let refund = 0;
    let pay = 0;
    let reach = 1;
    for (let a = 1; a <= 3; a++) {
      const passNow = reach * P;
      // this branch paid `a` fees; on the second attempt that is $1,000, with $500 back on a first payout
      fees += passNow * a * 500;
      refund += passNow * q1 * 500;
      pay += passNow * payout;
      reach *= 1 - P;
    }
    fees += reach * 3 * 500;
    const c = cellNumbers(P, payout, q1, money);
    expect(c.expectedFees).toBeCloseTo(fees, 9);
    expect(c.expectedRefund).toBeCloseTo(refund, 9);
    expect(c.net).toBeCloseTo(pay - fees + refund, 9);
  });
});

describe('phase combination', () => {
  const outcomes = (causes: number[], days: number[]) =>
    ({ n: causes.length, cause: Uint8Array.from(causes), days: Uint16Array.from(days), result: undefined as never });

  it('adds phase 2 causes weighted by the phase 1 pass chance, and sums to 100%', () => {
    const p1 = phaseStats(outcomes([0, 0, 0, 1, 2], [3, 4, 5, 2, 6])); // pass 60%
    const p2 = phaseStats(outcomes([0, 0, 3, 5], [4, 4, 1, 120])); // pass 50%
    const s = attemptShares([p1, p2]);
    expect(s.pass).toBeCloseTo(0.3, 12);
    expect(s.daily).toBeCloseTo(0.2, 12);
    expect(s.max).toBeCloseTo(0.2, 12);
    expect(s.both).toBeCloseTo(0.6 * 0.25, 12);
    expect(s.unfinished).toBeCloseTo(0.6 * 0.25, 12);
    expect(CAUSES.reduce((a, c) => a + s[c], 0)).toBeCloseTo(1, 12);
  });

  it('convolves days to pass and reads quantiles', () => {
    const p1 = phaseStats(outcomes([0, 0], [3, 5]));
    const p2 = phaseStats(outcomes([0, 0], [4, 4]));
    const pmf = convolve([p1.passDays, p2.passDays]);
    expect(pmf[7]).toBeCloseTo(0.5, 12);
    expect(pmf[9]).toBeCloseTo(0.5, 12);
    expect(pmfQuantile(pmf, 0.5)).toBe(7);
    expect(pmfQuantile(pmf, 0.9)).toBe(9);
    expect(pmfQuantile(new Float64Array(3), 0.5)).toBeNull();
  });

  it('resamples days to the first payout across failed attempts, passes and the funded stage', () => {
    const always = outcomes([0], [5]);
    const fo = { n: 1, trader: Float64Array.of(1), firstPayoutDay: Uint16Array.of(12), payouts: Uint16Array.of(1), lost: Uint8Array.of(0), result: undefined as never };
    const d = daysToFirstPayout([always, always], fo, 3, 1, 100);
    expect(new Set(d)).toEqual(new Set([22]));
    // one failure of 2 days, then a pass: 2 + 5 + 12 or 5 + 12
    const mixed = outcomes([1, 0], [2, 5]);
    const d2 = daysToFirstPayout([mixed], fo, 3, 1, 2_000);
    expect([...new Set(d2)].sort()).toEqual([17, 19, 21]);
  });
});

describe('sizing basis', () => {
  it('room gives $1,000 and balance gives $1,040 at $104,000 with a $99,000 breach level', () => {
    const room = toSizing(0.01, 'room', 100_000, 5_000, true);
    expect(room.base).toEqual({ kind: 'pctRoom', pct: 0.2 });
    expect(room.capToDailyRoom).toBe(true);
    const a = acct({ balance: 104_000, peak: 104_000 });
    const gate = { breachLevel: 99_000, dailyRoom: null, allowTrade: true };
    expect(targetRisk(room, a, gate, 20, DEFAULT_INSTRUMENT)).toBeCloseTo(1_000, 9);
    expect(targetRisk(toSizing(0.01, 'balance', 100_000, 5_000, true), a, gate, 20, DEFAULT_INSTRUMENT)).toBeCloseTo(1_040, 9);
    expect(toSizing(0.01, 'cash', 100_000, 5_000, false).base).toEqual({ kind: 'fixedCash', amount: 1_000 });
  });
});

// --- grid fixtures -----------------------------------------------------------------------------------

const ev = (type: string, day: number, data?: Record<string, number>): RecordedEvent =>
  ({ type, terminal: type !== EV.payout, day, trade: 0, balance: 0, ...(data ? { data } : {}) });
const p = (events: RecordedEvent[]): PathSummary => ({
  finalBalance: 0, maxDdAbs: 0, maxDdPct: 0, longestLosingStreak: 0, tradesTaken: 1, tradesSkipped: 0,
  overRiskTrades: 0, underRiskTrades: 0, realizedRiskPct: { min: 0, median: 0, max: 0 }, events,
});
const res = (paths: PathSummary[], days = 120): SimResult =>
  ({ config: { days } as never, paths, bands: undefined as never, durationMs: 0 });

describe('grid', () => {
  it('marks two identical funded columns as tied and builds rows that sum to 100%', () => {
    const s = defaultScenario();
    s.grid = { eval: { from: 0.01, to: 0.01, step: 0.0025 }, funded: { from: 0.005, to: 0.01, step: 0.005 } };
    const plan = planGrid(s);
    expect(plan.configs).toHaveLength(4);
    const n = 200;
    const phase1 = res(Array.from({ length: n }, (_, i) => p(i % 4 === 3 ? [ev(EV.daily, 2)] : [ev(EV.pass, 5 + (i % 3))])));
    const phase2 = res(Array.from({ length: n }, (_, i) => p(i % 5 === 4 ? [ev(EV.max, 3)] : i % 7 === 6 ? [] : [ev(EV.pass, 4)])));
    const fundedPaths = () =>
      res(Array.from({ length: n }, (_, i) => p(i % 2 ? [ev(EV.payout, 10, { gross: 5000, trader: 4000 + i })] : [ev(EV.max, 30)])));
    const g = buildGrid(plan, [phase1, phase2, fundedPaths(), fundedPaths()], money, 7, 100);
    const row = g.rows[0];
    expect(CAUSES.reduce((a, c) => a + row.attempt[c], 0)).toBeCloseTo(1, 12);
    expect(row.attempt.unfinished).toBeGreaterThan(0);
    expect(g.cells[0][0].net).toBe(g.cells[0][1].net);
    expect(g.best).not.toBeNull();
    const other = g.cells[0].find((c) => !c.best)!;
    expect(other.tied).toBe(true);
  });

  it('does not tie a clearly worse column, and has no best cell when every cell loses money', () => {
    const s = defaultScenario();
    s.grid = { eval: { from: 0.01, to: 0.01, step: 0.0025 }, funded: { from: 0.005, to: 0.01, step: 0.005 } };
    const plan = planGrid(s);
    const n = 400;
    const pass = res(Array.from({ length: n }, () => p([ev(EV.pass, 5)])));
    const rich = res(Array.from({ length: n }, (_, i) => p([ev(EV.payout, 10, { gross: 1, trader: 9_000 + (i % 50) })])));
    const poor = res(Array.from({ length: n }, (_, i) => p(i % 2 ? [ev(EV.payout, 10, { gross: 1, trader: 100 })] : [ev(EV.max, 3)])));
    const g = buildGrid(plan, [pass, pass, rich, poor], money, 7, 100);
    expect(g.best?.j).toBe(0);
    expect(g.cells[0][1].tied).toBe(false);

    const none = res(Array.from({ length: n }, () => p([ev(EV.max, 3)])));
    const lose = buildGrid(plan, [none, none, rich, rich], money, 7, 50);
    expect(lose.best).toBeNull();
    expect(lose.cells.flat().some((c) => c.best || c.tied)).toBe(false);
    expect(lose.top.net).toBe(-1_500);
  });
});

describe('prop rulesets on the engine', () => {
  it('resolves propPhase and propFunded from the registry and reports unfinished paths', async () => {
    const s = defaultScenario();
    s.phases[0].target = { kind: 'pct', value: 5 }; // unreachable
    s.phases[0].maxLoss.value = 0.99;
    s.phases[0].daily.enabled = false;
    const [r] = await runBatchWith(inlineExecutor(1), [phaseConfig(s, 0, 0.0025, 50)]);
    const o = phaseOutcomes(r);
    expect([...o.cause].every((c) => c === 5)).toBe(true);
    expect([...o.days].every((d) => d === 120)).toBe(true);
  });

  it('runs a small grid end to end with shared seeds', async () => {
    const s = defaultScenario();
    s.grid = { eval: { from: 0.005, to: 0.01, step: 0.005 }, funded: { from: 0.005, to: 0.01, step: 0.005 } };
    s.paths = 300;
    const plan = planGrid(s);
    expect(new Set(plan.configs.map((c) => c.seed)).size).toBe(1);
    const results = await runBatchWith(inlineExecutor(2), plan.configs);
    const g = buildGrid(plan, results, money, s.seed, 50);
    expect(g.cells).toHaveLength(2);
    expect(g.cells[0]).toHaveLength(2);
    for (const r of g.rows) expect(CAUSES.reduce((a, c) => a + r.attempt[c], 0)).toBeCloseTo(1, 9);
    // higher evaluation risk passes faster
    expect(g.rows[1].daysMedian!).toBeLessThanOrEqual(g.rows[0].daysMedian!);
    const fo = fundedOutcomes(results[plan.fundedIdx(0)]);
    expect(fo.n).toBe(300);
  });

  it('leaves the outcome stream untouched by excursions', async () => {
    const s = defaultScenario();
    s.funded.daily.enabled = false;
    s.funded.maxLoss.value = 0.99;
    s.funded.payoutEvery = 1000;
    const on = fundedConfig(s, 0.005, 100);
    s.excursions = { loserMfeR: 0, winnerMaeR: 0 };
    const off = fundedConfig(s, 0.005, 100);
    const [a, b] = await runBatchWith(inlineExecutor(1), [on, off]);
    expect(a.paths.map((x) => x.finalBalance)).toEqual(b.paths.map((x) => x.finalBalance));
    expect(a.paths.map((x) => x.tradesTaken)).toEqual(b.paths.map((x) => x.tradesTaken));
  });
});
