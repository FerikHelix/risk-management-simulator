import { describe, expect, it } from 'vitest';
import { runBatchWith } from '../../../src/engine/scheduler.ts';
import { inlineExecutor } from '../../../src/engine/inline-executor.ts';
import { config, recorded, resetRecorded } from './helpers.ts';

const strip = (r: Awaited<ReturnType<typeof runBatchWith>>[number]) => ({
  paths: r.paths,
  bands: Object.fromEntries(Object.entries(r.bands).map(([k, v]) => [k, Array.from(v as Float32Array)])),
});

describe('scheduler', () => {
  it('gives identical per-path results with 1 worker and 4 workers in shuffled order', async () => {
    const cfg = config({ paths: 1100, days: 40 });
    const [one] = await runBatchWith(inlineExecutor(1), [cfg]);
    let k = 0;
    const shuffled = inlineExecutor(4, () => [7, 0, 3, 11, 1][k++ % 5]);
    const [four] = await runBatchWith(shuffled, [cfg]);
    expect(strip(four)).toEqual(strip(one));
    expect(one.paths).toHaveLength(1100);
    expect(one.bands.p50).toHaveLength(41);
  });

  it('reports progress up to 1 and returns stress variants with labels', async () => {
    const seen: number[] = [];
    const [r] = await runBatchWith(inlineExecutor(2), [config({ paths: 600, days: 20, stressTest: true })], (f) => seen.push(f));
    expect(seen.at(-1)).toBe(1);
    expect(seen.every((f, i) => i === 0 || f >= seen[i - 1])).toBe(true);
    expect(r.variants?.map((v) => v.label)).toEqual(['Win rate −5 pts', 'Win rate +5 pts']);
    expect(r.variants?.[0].result.paths).toHaveLength(600);
  });

  it('stops within 250 ms of cancel and never resolves a partial result', async () => {
    const controller = new AbortController();
    const exec = inlineExecutor(2, () => 5);
    const run = runBatchWith(exec, [config({ paths: 20_000, days: 250 })], undefined, controller.signal);
    await new Promise((r) => setTimeout(r, 60));
    const t0 = performance.now();
    controller.abort();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    expect(performance.now() - t0).toBeLessThan(250);
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const c = new AbortController();
    c.abort();
    await expect(runBatchWith(inlineExecutor(1), [config()], undefined, c.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('shares seeds across a batch: configs differing only in sizing see the same outcomes on every path', async () => {
    resetRecorded();
    const base = config({ paths: 30, days: 60, ruleset: { id: 'test-recorder', config: {} } });
    await runBatchWith(inlineExecutor(1), [
      { ...base, sizing: { base: { kind: 'fixedLot', lots: 0.05 } } },
      { ...base, sizing: { base: { kind: 'pctBalance', pct: 0.02 } } },
    ]);
    // recorder registers paths in execution order: 30 for the first config, then 30 for the second
    for (let p = 0; p < 30; p++) {
      const a = recorded[p].trades.map((t) => t.outcome);
      const b = recorded[30 + p].trades.map((t) => t.outcome);
      const n = Math.min(a.length, b.length);
      expect(b.slice(0, n)).toEqual(a.slice(0, n));
    }
  });
});
