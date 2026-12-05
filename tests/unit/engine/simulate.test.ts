import { describe, expect, it } from 'vitest';
import { simulateRange } from '../../../src/engine/simulate.ts';
import { computeBands, percentile } from '../../../src/engine/stats.ts';
import { variantsFor } from '../../../src/engine/variants.ts';
import { config, recorded, resetRecorded, scripts } from './helpers.ts';

const allLosses = { winRate: 0, breakevenRate: 0, avgWinR: 1.5, lossR: 1, stopPoints: { min: 20, max: 20 }, tradesPerDay: 1 };

describe('path loop', () => {
  it('ends with a ruin event at the expected day and trade', () => {
    // $10,000, $1,000 per loss, ruin at 50%: the 5th loss on day index 4 hits $5,000
    const out = simulateRange(config({ paths: 1, days: 20, edge: allLosses, sizing: { base: { kind: 'fixedCash', amount: 1000 } } }), 0, 0, 1);
    const p = out.paths[0];
    expect(p.events).toHaveLength(1);
    expect(p.events[0]).toMatchObject({ type: 'ruin', terminal: true, day: 4, trade: 5, balance: 5000 });
    expect(p.finalBalance).toBe(5000);
    expect(p.tradesTaken).toBe(5);
    expect(p.longestLosingStreak).toBe(5);
    expect(p.maxDdPct).toBeCloseTo(0.5, 9);
    // equity stays flat after the path stops
    expect(Array.from(out.equity.slice(5, 21))).toEqual(new Array(16).fill(5000));
  });

  it('applies a ruleset balance change and sizes the next trade from it', () => {
    scripts.payout = { after: (acct) => (acct.tradeIndex === 1 ? [{ type: 'payout', terminal: false, setBalance: 100_000 }] : []) };
    resetRecorded();
    const out = simulateRange(config({
      startBalance: 107_060, paths: 1, days: 3, edge: allLosses,
      sizing: { base: { kind: 'pctBalance', pct: 0.01 } },
      ruleset: { id: 'test-recorder', config: { script: 'payout' } },
    }), 0, 0, 1);
    const [t1, t2] = recorded[0].trades;
    expect(t1.balanceBefore).toBe(107_060);
    // 1% of $107,060 = $1,070.60 target; 5.35 lots at $200 per lot risks $1,070, leaving $105,990.
    // The event records that balance; the payout then sets $100,000.
    expect(out.paths[0].events[0].balance).toBeCloseTo(105_990, 6);
    expect(t2.balanceBefore).toBe(100_000);
    expect(t2.riskTarget).toBeCloseTo(1000, 9);
    // the $5,990 withdrawal is a cash flow, not a drawdown: only the three losses count
    expect(out.paths[0].maxDdAbs).toBeCloseTo(1070 + 1000 + 990, 6);
  });

  it('respects allowTrade and riskOverride from the gate', () => {
    scripts.gated = { gate: (acct) => (acct.day % 2 === 0 ? { allowTrade: false } : { riskOverride: 50 }) };
    resetRecorded();
    const out = simulateRange(config({ paths: 1, days: 10, ruleset: { id: 'test-recorder', config: { script: 'gated' } } }), 0.5, 0, 1);
    expect(out.paths[0].tradesTaken).toBe(5);
    expect(recorded[0].trades.every((t) => t.riskTarget === 50)).toBe(true);
  });

  it('gives identical results for the same scenario and seed, whatever the split', () => {
    const cfg = config({ paths: 40, days: 60 });
    const whole = simulateRange(cfg, 0.5, 0, 40);
    const a = simulateRange(cfg, 0.5, 0, 13);
    const b = simulateRange(cfg, 0.5, 13, 40);
    expect([...a.paths, ...b.paths]).toEqual(whole.paths);
    expect(Array.from(a.equity).concat(Array.from(b.equity))).toEqual(Array.from(whole.equity));
  });

  it('gives two sizing rules the same trades on the same path', () => {
    resetRecorded();
    const base = config({ paths: 1, days: 80, ruleset: { id: 'test-recorder', config: {} }, edge: { ...allLosses, winRate: 0.5, stopPoints: { min: 10, max: 40 } } });
    simulateRange({ ...base, sizing: { base: { kind: 'fixedLot', lots: 0.1 } } }, 0.5, 0, 1);
    simulateRange({ ...base, sizing: { base: { kind: 'pctBalance', pct: 0.01 } } }, 0.5, 0, 1);
    const n = Math.min(recorded[0].trades.length, recorded[1].trades.length);
    expect(n).toBeGreaterThan(50);
    expect(recorded[1].trades.slice(0, n).map((t) => t.outcome)).toEqual(recorded[0].trades.slice(0, n).map((t) => t.outcome));
  });

  it('reports realized risk as min, median and max of risk over balance', () => {
    const p = simulateRange(config({ paths: 1, days: 30, sizing: { base: { kind: 'pctBalance', pct: 0.01 } } }), 0.5, 0, 1).paths[0];
    expect(p.realizedRiskPct.min).toBeGreaterThan(0.0095);
    expect(p.realizedRiskPct.max).toBeLessThanOrEqual(0.01 + 1e-12);
    expect(p.realizedRiskPct.median).toBeGreaterThanOrEqual(p.realizedRiskPct.min);
  });
});

describe('percentile bands', () => {
  it('matches a brute-force sort on a 200-path fixture and has days + 1 points', () => {
    const days = 30;
    const out = simulateRange(config({ paths: 200, days }), 0.5, 0, 200);
    const bands = computeBands(out.equity, 200, days + 1);
    expect(bands.p50).toHaveLength(days + 1);
    expect(bands.p5[0]).toBe(10_000);
    expect(bands.p95[0]).toBe(10_000);
    for (let j = 0; j <= days; j++) {
      const column = Array.from({ length: 200 }, (_, i) => out.equity[i * (days + 1) + j]);
      for (const [key, q] of [['p5', 0.05], ['p25', 0.25], ['p50', 0.5], ['p75', 0.75], ['p95', 0.95]] as const) {
        expect(bands[key][j]).toBeCloseTo(Math.fround(percentile(column, q)), 0);
      }
    }
  });

  it('has 251 points for 250 days', () => {
    const out = simulateRange(config({ paths: 5, days: 250 }), 0.5, 0, 5);
    expect(computeBands(out.equity, 5, 251).p50).toHaveLength(251);
  });

  it('reports each finished column so long band jobs can show progress', () => {
    const out = simulateRange(config({ paths: 5, days: 20 }), 0.5, 0, 5);
    const seen: number[] = [];
    computeBands(out.equity, 5, 21, (n) => seen.push(n));
    expect(seen).toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
  });
});

describe('stress-test variants', () => {
  it('adds win rate -5 and +5 point variants with labels', () => {
    const v = variantsFor(config({ stressTest: true }));
    expect(v.map((x) => x.label)).toEqual(['Base', 'Win rate −5 pts', 'Win rate +5 pts']);
    expect(v.map((x) => x.winRate)).toEqual([0.5, 0.45, 0.55]);
    expect(variantsFor(config())).toHaveLength(1);
  });

  it('shares the stop-distance sequence across variants', () => {
    resetRecorded();
    const cfg = config({
      paths: 1, days: 40, startBalance: 1_000_000,
      edge: { ...allLosses, winRate: 0.5, stopPoints: { min: 10, max: 50 } },
      sizing: { base: { kind: 'fixedLot', lots: 1 } },
      ruleset: { id: 'test-recorder', config: {} },
    });
    for (const v of variantsFor({ ...cfg, stressTest: true })) simulateRange(cfg, v.winRate, 0, 1);
    const stops = recorded.map((r) => r.trades.map((t) => t.riskRealized));
    expect(stops[1]).toEqual(stops[0]);
    expect(stops[2]).toEqual(stops[0]);
    const wins = recorded.map((r) => r.trades.filter((t) => t.outcome === 'win').length);
    expect(wins[1]).toBeLessThanOrEqual(wins[0]);
    expect(wins[2]).toBeGreaterThanOrEqual(wins[0]);
  });
});
