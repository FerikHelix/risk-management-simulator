import { describe, expect, it } from 'vitest';
import { computeMetrics, percentileSorted, shareReaching } from '../../../src/features/sizing/metrics.ts';
import { path, result } from './fixtures.ts';

// Five paths with known answers.
const paths = [
  path({ finalBalance: 8_000, maxDdPct: 0.3, longestLosingStreak: 9, tradesSkipped: 2, overRiskTrades: 1,
    realizedRiskPct: { min: 0.004, median: 0.009, max: 0.02 }, events: [{ type: 'ruin', terminal: true, day: 3, trade: 3, balance: 5000 }] }),
  path({ finalBalance: 9_000, maxDdPct: 0.2, longestLosingStreak: 6, realizedRiskPct: { min: 0.005, median: 0.01, max: 0.015 } }),
  path({ finalBalance: 10_000, maxDdPct: 0.1, longestLosingStreak: 5, overRiskTrades: 3, realizedRiskPct: { min: 0.006, median: 0.011, max: 0.014 } }),
  path({ finalBalance: 12_000, maxDdPct: 0.05, longestLosingStreak: 4, realizedRiskPct: { min: 0.007, median: 0.012, max: 0.013 } }),
  path({ finalBalance: 15_000, maxDdPct: 0.199999999999, longestLosingStreak: 3, realizedRiskPct: { min: 0.008, median: 0.013, max: 0.012 } }),
];

describe('per-method metrics', () => {
  const m = computeMetrics('pctBalance', '% of balance', result(paths), 0.2);

  it('computes ending balance percentiles', () => {
    expect(m.medianEnd).toBe(10_000);
    // type 7: h = 4 × 0.05 = 0.2, between 8,000 and 9,000
    expect(m.p5End).toBeCloseTo(8_200, 9);
  });

  it('computes median maximum drawdown and the share reaching the depth, counting a hair under 20% as 20%', () => {
    expect(m.medianMaxDd).toBeCloseTo(0.199999999999, 12);
    expect(m.shareReachingDepth).toBeCloseTo(3 / 5, 12);
  });

  it('counts ruin from personal ruin events', () => {
    expect(m.ruinShare).toBeCloseTo(1 / 5, 12);
  });

  it('computes losing streak percentiles', () => {
    expect(m.streakMedian).toBe(5);
    expect(m.streakP95).toBeCloseTo(6 + 0.8 * 3, 9); // h = 3.8
  });

  it('reports realized risk as the lowest, the median of medians and the highest', () => {
    expect(m.realizedRisk).toEqual({ min: 0.004, median: 0.011, max: 0.02 });
  });

  it('sums over-risk and skipped trades', () => {
    expect(m.overRiskTrades).toBe(4);
    expect(m.skippedTrades).toBe(2);
    expect(m.tradesTaken).toBe(50);
  });

  it('ignores paths with no trades for realized risk', () => {
    const none = computeMetrics('fixedLot', 'Fixed lot', result([path({ tradesTaken: 0, realizedRiskPct: { min: 0, median: 0, max: 0 } })]), 0.2);
    expect(none.realizedRisk).toEqual({ min: 0, median: 0, max: 0 });
  });

  it('percentile and share helpers handle the edges', () => {
    expect(percentileSorted([], 0.5)).toBeNaN();
    expect(percentileSorted([4], 0.95)).toBe(4);
    expect(shareReaching([], 0.2)).toBe(0);
  });
});
