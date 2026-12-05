import { describe, expect, it } from 'vitest';
import { runBatchWith } from '../../../src/engine/scheduler.ts';
import { inlineExecutor } from '../../../src/engine/inline-executor.ts';
import { analyze, runSummary } from '../../../src/features/sizing/analysis.ts';
import { enabledMethods, toSimConfig } from '../../../src/features/sizing/methods.ts';
import { computeMetrics } from '../../../src/features/sizing/metrics.ts';
import { SWEEP_LEVELS, SWEEP_PATHS, planSweep, summarizeSweep } from '../../../src/features/sizing/sweep.ts';
import { defaultScenario } from '../../../src/features/sizing/scenario.ts';
import { checkSummary } from '../../../src/lib/storage/index.ts';

describe('highest safe risk sweep', () => {
  it('plans 12 levels from 0.25% to 3.00% for each enabled method, same seed, 2,000 paths', () => {
    const s = defaultScenario();
    s.enabled.fixedCash = false;
    const plan = planSweep(s);
    expect(SWEEP_LEVELS).toEqual([0.0025, 0.005, 0.0075, 0.01, 0.0125, 0.015, 0.0175, 0.02, 0.0225, 0.025, 0.0275, 0.03]);
    expect(plan.configs).toHaveLength(48);
    expect(new Set(plan.configs.map((c) => c.seed))).toEqual(new Set([s.seed]));
    expect(plan.configs.every((c) => c.paths === SWEEP_PATHS && !c.stressTest)).toBe(true);
    expect(plan.index[13]).toEqual({ id: 'pctBalance', level: 0.005 });
    expect(plan.configs[13].sizing.base).toEqual({ kind: 'pctBalance', pct: 0.005 });
  });

  it('per-method results match a direct computation on the same batch', async () => {
    const s = defaultScenario();
    s.days = 120;
    s.enabled = { fixedLot: true, fixedCash: false, pctBalance: true, pctRoom: false, stepDown: false };
    const plan = planSweep(s, 300);
    const results = await runBatchWith(inlineExecutor(2), plan.configs);
    const sweep = summarizeSweep(s, plan, results);
    expect(sweep.lines.map((l) => l.id)).toEqual(['fixedLot', 'pctBalance']);
    for (const line of sweep.lines) {
      const direct = SWEEP_LEVELS.map((level) => {
        const k = plan.index.findIndex((x) => x.id === line.id && x.level === level);
        const reached = results[k].paths.filter((p) => p.maxDdPct >= s.goal.depth - 1e-9).length;
        return reached / results[k].paths.length;
      });
      expect(line.shares).toEqual(direct);
      const ok = SWEEP_LEVELS.filter((_, i) => direct[i] <= s.goal.maxShare);
      expect(line.highestSafe).toBe(ok.length ? Math.max(...ok) : null);
    }
    // higher risk means deeper drawdowns on the same trades
    const bal = sweep.lines[1].shares;
    expect(bal[11]).toBeGreaterThan(bal[0]);
  });

  it('reports no safe level when even 0.25% breaks the limit', () => {
    const s = defaultScenario();
    s.goal = { depth: 0.001, maxShare: 0 };
    s.enabled = { fixedLot: false, fixedCash: false, pctBalance: true, pctRoom: false, stepDown: false };
    const plan = planSweep(s, 10);
    const fake = plan.configs.map((c) => ({
      config: c, bands: undefined as never, durationMs: 0,
      paths: [{ maxDdPct: 0.01 } as never],
    }));
    expect(summarizeSweep(s, plan, fake).lines[0].highestSafe).toBeNull();
  });
});

describe('analysis of a comparison run', () => {
  it('ranks the methods, builds the stress cases and a compact run summary', async () => {
    const s = defaultScenario();
    s.days = 100;
    s.paths = 500;
    s.stress = true;
    const ids = enabledMethods(s);
    const results = await runBatchWith(inlineExecutor(2), ids.map((id) => toSimConfig(s, id)));
    const a = analyze(s, ids, results);
    expect(a.runs.map((r) => r.id)).toEqual(ids);
    expect(a.ranking.rows).toHaveLength(5);
    expect(a.runs[2].metrics).toEqual(computeMetrics('pctBalance', '% of balance', results[2], 0.2));
    expect(a.stress?.cases.map((c) => c.winRate)).toEqual([0.45, 0.5, 0.55]);
    expect(a.stress?.cases[0].label).toBe('Win rate −5 pts');
    expect(a.stress?.summary.leaders).toHaveLength(3);

    const summary = runSummary(a, '2026-12-05T00:00:00.000Z');
    expect(() => checkSummary(summary)).not.toThrow();
    expect(summary.metrics.ranking).toMatch(/ > /);
    expect(summary.metrics['median % of balance']).toBe(Math.round(a.runs[2].metrics.medianEnd));
  });

  it('has no stress section when the stress test is off', async () => {
    const s = defaultScenario();
    s.days = 20;
    s.paths = 50;
    const results = await runBatchWith(inlineExecutor(1), [toSimConfig(s, 'fixedLot')]);
    expect(analyze(s, ['fixedLot'], results).stress).toBeNull();
  });
});
