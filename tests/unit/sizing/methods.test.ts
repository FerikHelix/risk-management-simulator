import { describe, expect, it } from 'vitest';
import { runBatchWith } from '../../../src/engine/scheduler.ts';
import { inlineExecutor } from '../../../src/engine/inline-executor.ts';
import { enabledMethods, floorToStep, matchedLots, methodParam, toSimConfig, toSizing } from '../../../src/features/sizing/methods.ts';
import { computeMetrics } from '../../../src/features/sizing/metrics.ts';
import { METHOD_IDS, defaultScenario, isSizingScenario } from '../../../src/features/sizing/scenario.ts';
import { recorded, resetRecorded } from '../engine/helpers.ts';

describe('method presets', () => {
  it('matches fixed lot at the midpoint stop: $10,000 at 1%, 15-45 pips, $10 a pip gives 0.33 lots', () => {
    const s = defaultScenario();
    expect(matchedLots(s)).toBe(0.33);
    expect(toSizing(s, 'fixedLot')).toEqual({ base: { kind: 'fixedLot', lots: 0.33 } });
  });

  it('matches % of room: a 1% target with a 50% ruin level gives 2% of room', () => {
    const s = defaultScenario();
    expect(methodParam(s, 'pctRoom')).toBeCloseTo(0.02, 12);
    // first-trade risk: 2% of (10,000 - 5,000) = $100
    expect(methodParam(s, 'pctRoom') * (s.startBalance * (1 - s.ruinPct))).toBeCloseTo(100, 9);
  });

  it('maps every method to the same first-trade target when matched', () => {
    const s = defaultScenario();
    expect(toSizing(s, 'fixedCash')).toEqual({ base: { kind: 'fixedCash', amount: 100 } });
    expect(toSizing(s, 'pctBalance')).toEqual({ base: { kind: 'pctBalance', pct: 0.01 } });
    expect(toSizing(s, 'stepDown')).toEqual({ base: { kind: 'pctBalance', pct: 0.01 }, ddScaling: { thresholdPct: 0.05, factor: 0.5 } });
  });

  it('uses the entered parameters when matching is off', () => {
    const s = { ...defaultScenario(), matchStart: false };
    s.manual = { fixedLot: 0.5, fixedCash: 250, pctBalance: 0.02, pctRoom: 0.03, stepDown: 0.015 };
    expect(toSizing(s, 'fixedLot').base).toEqual({ kind: 'fixedLot', lots: 0.5 });
    expect(toSizing(s, 'fixedCash').base).toEqual({ kind: 'fixedCash', amount: 250 });
    expect(toSizing(s, 'pctRoom').base).toEqual({ kind: 'pctRoom', pct: 0.03 });
    expect(toSizing(s, 'stepDown').base).toEqual({ kind: 'pctBalance', pct: 0.015 });
  });

  it('applies the minimum-lot policy when the matched lot rounds below the minimum', () => {
    const s = defaultScenario();
    s.riskPct = 0.0001; // $1 target, 0.0033 lots
    expect(matchedLots(s)).toBe(0.01);
    s.instrument.minLotPolicy = 'skip';
    expect(matchedLots(s)).toBe(0);
  });

  it('floors to the lot step without floating-point drift', () => {
    expect(floorToStep(0.3333, 0.01)).toBe(0.33);
    expect(floorToStep(0.29999999, 0.01)).toBe(0.3);
    expect(floorToStep(1.7, 0.1)).toBe(1.7);
    expect(floorToStep(3.9, 1)).toBe(3);
  });

  it('builds configs that share the seed and use the personal ruin level', () => {
    const s = defaultScenario();
    const cfgs = METHOD_IDS.map((id) => toSimConfig(s, id));
    expect(new Set(cfgs.map((c) => c.seed))).toEqual(new Set([7]));
    expect(cfgs[0].ruleset).toEqual({ id: 'personal', config: { ruinPct: 0.5 } });
    expect(cfgs[0].edge.stopPoints).toEqual({ min: 15, max: 45 });
    expect(cfgs[0]).toMatchObject({ startBalance: 10_000, days: 250, paths: 5_000, stressTest: false });
  });

  it('leaves a switched-off method out of the run', () => {
    const s = defaultScenario();
    s.enabled.fixedCash = false;
    expect(enabledMethods(s)).toEqual(['fixedLot', 'pctBalance', 'pctRoom', 'stepDown']);
  });

  it('defaults form a valid scenario, and broken ones are rejected', () => {
    expect(isSizingScenario(defaultScenario())).toBe(true);
    expect(isSizingScenario({ ...defaultScenario(), riskPct: 'x' })).toBe(false);
    expect(isSizingScenario({ ...defaultScenario(), enabled: { fixedLot: true } })).toBe(false);
    expect(isSizingScenario(null)).toBe(false);
  });
});

describe('methods on the real engine', () => {
  it('every method sees the same wins, losses and stop distances on path 1 with seed 7', async () => {
    const s = defaultScenario();
    s.days = 60;
    resetRecorded();
    for (const id of METHOD_IDS) {
      const cfg = { ...toSimConfig(s, id, { paths: 1 }), ruleset: { id: 'test-recorder', config: undefined } };
      await runBatchWith(inlineExecutor(1), [cfg]);
    }
    expect(recorded).toHaveLength(5);
    const seq = (i: number) =>
      recorded[i].trades.map((t) => `${t.outcome}@${(t.riskRealized / (t.lots * 10)).toFixed(6)}`);
    const ref = seq(0);
    expect(ref.length).toBe(60);
    for (let i = 1; i < 5; i++) {
      const other = seq(i);
      expect(other).toEqual(ref.slice(0, other.length));
    }
  });

  it('exposes fixed lot risk spread: 0.50% to 1.49% on a $10,000 balance, while % of balance stays at 1.00%', async () => {
    const s = defaultScenario();
    s.days = 1; // one trade per path, every trade on a $10,000 balance
    s.paths = 4000;
    const [lot, bal] = await runBatchWith(inlineExecutor(2), [toSimConfig(s, 'fixedLot'), toSimConfig(s, 'pctBalance')]);
    const m = computeMetrics('fixedLot', 'Fixed lot', lot, 0.2);
    expect(m.realizedRisk.min).toBeGreaterThanOrEqual(0.00495 - 1e-9); // 15 pips × 0.33 × $10 = $49.50
    expect(m.realizedRisk.min).toBeLessThan(0.0051);
    expect(m.realizedRisk.max).toBeLessThanOrEqual(0.01485 + 1e-9); // 45 pips = $148.50
    expect(m.realizedRisk.max).toBeGreaterThan(0.0146);
    const b = computeMetrics('pctBalance', '% of balance', bal, 0.2);
    // rounding down to 0.01 lots can only shave risk, by at most one lot step
    expect(b.realizedRisk.max).toBeLessThanOrEqual(0.01 + 1e-9);
    expect(b.realizedRisk.min).toBeGreaterThan(0.0095);
  });
});
