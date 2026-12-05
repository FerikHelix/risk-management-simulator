import { describe, expect, it } from 'vitest';
import { drawOutcome, BE, LOSS, WIN, type Outcome } from '../../../src/engine/outcomes.ts';
import { pathRng } from '../../../src/engine/rng.ts';
import { DEFAULT_EDGE, withEdgeDefaults } from '../../../src/engine/defaults.ts';
import { simulateRange } from '../../../src/engine/simulate.ts';
import { config } from './helpers.ts';

describe('trade outcomes', () => {
  it('matches configured win, breakeven and loss rates within 0.3 points over 1M draws', () => {
    const edge = { ...DEFAULT_EDGE, winRate: 0.42, breakevenRate: 0.13, stopPoints: { min: 10, max: 30 } };
    const r = pathRng(9, 0, 0);
    const out: Outcome = { kind: 0, stop: 0 };
    const counts = [0, 0, 0];
    let stopMin = Infinity;
    let stopMax = -Infinity;
    const n = 1_000_000;
    for (let i = 0; i < n; i++) {
      drawOutcome(r, edge, edge.winRate, out);
      counts[out.kind]++;
      stopMin = Math.min(stopMin, out.stop);
      stopMax = Math.max(stopMax, out.stop);
    }
    expect(Math.abs(counts[WIN] / n - 0.42)).toBeLessThan(0.003);
    expect(Math.abs(counts[BE] / n - 0.13)).toBeLessThan(0.003);
    expect(Math.abs(counts[LOSS] / n - 0.45)).toBeLessThan(0.003);
    expect(stopMin).toBeGreaterThanOrEqual(10);
    expect(stopMax).toBeLessThan(30);
  });

  it('fills every missing edge field with the spec defaults', () => {
    expect(withEdgeDefaults(undefined)).toEqual({
      winRate: 0.5, breakevenRate: 0, avgWinR: 1.5, lossR: 1, stopPoints: { min: 20, max: 20 }, tradesPerDay: 1,
    });
  });

  it('runs a scenario with no edge fields set', () => {
    const cfg = config({ paths: 10, days: 30 });
    // @ts-expect-error simulating a scenario where the user set no edge data
    cfg.edge = undefined;
    const out = simulateRange(cfg, 0.5, 0, 10);
    expect(out.paths).toHaveLength(10);
    expect(out.paths.every((p) => p.tradesTaken > 0)).toBe(true);
  });
});
