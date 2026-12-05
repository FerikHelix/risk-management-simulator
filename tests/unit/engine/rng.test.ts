import { describe, expect, it } from 'vitest';
import { AUX_STREAM, OUTCOME_STREAM, pathRng } from '../../../src/engine/rng.ts';
import { simulateRange } from '../../../src/engine/simulate.ts';
import { config, recorded, resetRecorded, scripts } from './helpers.ts';

const take = (r: () => number, n: number) => Array.from({ length: n }, r);

describe('seeded streams', () => {
  it('gives the same sequence for the same seed and path', () => {
    expect(take(pathRng(42, 7, OUTCOME_STREAM), 50)).toEqual(take(pathRng(42, 7, OUTCOME_STREAM), 50));
  });

  it('gives different sequences for different paths, seeds and streams', () => {
    const a = take(pathRng(42, 7, OUTCOME_STREAM), 5);
    expect(take(pathRng(42, 8, OUTCOME_STREAM), 5)).not.toEqual(a);
    expect(take(pathRng(43, 7, OUTCOME_STREAM), 5)).not.toEqual(a);
    expect(take(pathRng(42, 7, AUX_STREAM), 5)).not.toEqual(a);
  });

  it('produces uniform values in [0, 1)', () => {
    const r = pathRng(1, 0, OUTCOME_STREAM);
    let sum = 0;
    let min = 1;
    let max = 0;
    const n = 1_000_000;
    for (let i = 0; i < n; i++) {
      const x = r();
      sum += x;
      if (x < min) min = x;
      if (x > max) max = x;
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThan(1);
    expect(sum / n).toBeCloseTo(0.5, 2);
  });

  it('leaves the outcome stream unchanged when a ruleset consumes the aux stream', () => {
    scripts.greedyAux = { after: (_a, _t, aux) => { for (let i = 0; i < 17; i++) aux(); return []; } };
    resetRecorded();
    const base = config({ paths: 5, days: 40, sizing: { base: { kind: 'fixedLot', lots: 1 } } });
    simulateRange({ ...base, ruleset: { id: 'test-recorder', config: {} } }, 0.5, 0, 5);
    simulateRange({ ...base, ruleset: { id: 'test-recorder', config: { script: 'greedyAux' } } }, 0.5, 0, 5);
    for (let p = 0; p < 5; p++) {
      const plain = recorded[p].trades.map((t) => [t.outcome, t.riskRealized]);
      const greedy = recorded[p + 5].trades.map((t) => [t.outcome, t.riskRealized]);
      expect(greedy).toEqual(plain);
    }
  });
});
