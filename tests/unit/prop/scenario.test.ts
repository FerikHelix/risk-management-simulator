import { describe, expect, it } from 'vitest';
import { runBatchWith } from '../../../src/engine/scheduler.ts';
import { inlineExecutor } from '../../../src/engine/inline-executor.ts';
import { encodeScenario, registerScenarioSchema } from '../../../src/lib/share/index.ts';
import { NEGATIVE_EDGE, recommendation, riskPct } from '../../../src/features/prop/copy.ts';
import { isNonPositiveEdge } from '../../../src/features/prop/expectancy.ts';
import { planGrid } from '../../../src/features/prop/configs.ts';
import { buildGrid } from '../../../src/features/prop/grid.ts';
import { isPropScenario, levels } from '../../../src/features/prop/scenario.ts';
import { applyTemplate, defaultScenario, fundedWarnings } from '../../../src/features/prop/templates.ts';

describe('templates', () => {
  it('"2-step classic" fills the spec values', () => {
    const s = applyTemplate(defaultScenario(), 'two-step');
    expect(s.phases).toHaveLength(2);
    for (const p of s.phases) {
      expect(p.size).toBe(100_000);
      expect(p.daily).toEqual({ enabled: true, pct: 0.05, basis: 'initial' });
      expect(p.maxLoss).toEqual({ kind: 'pct', value: 0.1, style: 'static', lockAtStart: false });
      expect(p.minDays).toBe(4);
      expect(p.timeLimit).toBeNull();
    }
    expect(s.phases.map((p) => p.target)).toEqual([{ kind: 'pct', value: 0.08 }, { kind: 'pct', value: 0.05 }]);
    expect(s.funded).toMatchObject({ split: 0.8, payoutEvery: 10, minPayout: 100 });
    expect([s.fee, s.refund]).toEqual([500, true]);
  });

  it('"1-step trailing" and "Futures EOD trailing" match the design', () => {
    const one = applyTemplate(defaultScenario(), 'one-step');
    expect(one.phases).toHaveLength(1);
    expect(one.phases[0]).toMatchObject({ target: { value: 0.1 }, daily: { pct: 0.03 }, minDays: 3 });
    expect(one.phases[0].maxLoss).toEqual({ kind: 'pct', value: 0.06, style: 'eod', lockAtStart: true });
    expect(one.funded.buffer).toBe(6_000);
    const fut = applyTemplate(defaultScenario(), 'futures-eod');
    expect(fut.phases[0]).toMatchObject({ size: 50_000, target: { kind: 'amount', value: 3_000 }, daily: { enabled: false } });
    expect(fut.phases[0].maxLoss).toEqual({ kind: 'amount', value: 2_000, style: 'eod', lockAtStart: true });
    expect(fut.phases[0].consistency).toEqual({ enabled: true, maxShare: 0.4 });
    expect(fut.instrument).toMatchObject({ kind: 'futures', valuePerPointPerLot: 50, lotStep: 1, minLot: 1 });
    expect(fut.edge.stopPoints).toEqual({ min: 4, max: 12 });
    expect(fut.funded).toMatchObject({ split: 0.9, buffer: 2_000, minPayout: 500 });
    expect(fut.fee).toBe(150);
  });

  it('every template is a valid scenario and keeps the edge when switched', () => {
    let s = defaultScenario();
    s.edge.winRate = 0.45;
    for (const id of ['two-step', 'one-step', 'futures-eod'] as const) {
      s = applyTemplate(s, id);
      expect(isPropScenario(s)).toBe(true);
      expect(s.edge.winRate).toBe(0.45);
    }
    expect(isPropScenario({ ...s, phases: [] })).toBe(false);
  });

  it('warns about a locked trailing funded account with a $0 buffer', () => {
    const s = applyTemplate(defaultScenario(), 'one-step');
    expect(fundedWarnings(s)).toEqual([]);
    s.funded.buffer = 0;
    expect(fundedWarnings(s)).toEqual([
      'The funded breach level locks at the starting balance and there is no withdrawal buffer, so every payout puts the balance on the breach level.',
    ]);
    expect(fundedWarnings(defaultScenario())).toEqual([]); // static
  });
});

describe('grid levels', () => {
  it('defaults to 0.25% to 2.00% in 0.25-point steps on both axes', () => {
    const s = defaultScenario();
    expect(levels(s.grid.eval)).toEqual([0.0025, 0.005, 0.0075, 0.01, 0.0125, 0.015, 0.0175, 0.02]);
    const plan = planGrid(s);
    expect(plan.configs).toHaveLength(8 * 2 + 8);
  });

  it('gives 6 rows for 0.5% to 3.0% in 0.5-point steps', () => {
    expect(levels({ from: 0.005, to: 0.03, step: 0.005 })).toHaveLength(6);
  });
});

describe('recommendation and losing edge', () => {
  it('describes the best pair in one sentence', () => {
    expect(recommendation(0.01, 0.005, 2_940, 0.58, 3)).toBe(
      'Best expected result: 1.0% risk in the evaluation, 0.5% when funded. Expected net $2,940 per trader; 58% get funded within 3 attempts.',
    );
    expect(riskPct(0.0025)).toBe('0.25%');
    expect(riskPct(0.0175)).toBe('1.75%');
    expect(riskPct(0.02)).toBe('2.0%');
  });

  it('40% / 1.2R with costs is flagged with the exact warning, and no cell is recommended when all lose', async () => {
    const s = defaultScenario();
    s.edge.winRate = 0.4;
    s.edge.avgWinR = 1.2;
    s.instrument.commissionPerLot = 7;
    expect(isNonPositiveEdge(s)).toBe(true);
    expect(NEGATIVE_EDGE).toBe(
      'This edge loses money on average after costs. Higher risk can raise your pass chance, but every pass is paid for by more failed fees.',
    );
    s.paths = 200;
    s.grid = { eval: { from: 0.005, to: 0.02, step: 0.005 }, funded: { from: 0.005, to: 0.01, step: 0.005 } };
    const plan = planGrid(s);
    const g = buildGrid(plan, await runBatchWith(inlineExecutor(2), plan.configs), s, s.seed, 50);
    expect(g.cells.flat().every((c) => c.net < 0)).toBe(true);
    expect(g.best).toBeNull();
    expect(g.cells.flat().some((c) => c.best || c.tied)).toBe(false);
  });

  it('50% / 1.5R without costs is a positive edge', () => {
    expect(isNonPositiveEdge(defaultScenario())).toBe(false);
  });
});

describe('share link', () => {
  it('a two-phase scenario encodes to a short link', async () => {
    registerScenarioSchema('prop', { version: 1, validate: isPropScenario });
    const v = await encodeScenario('prop', defaultScenario());
    expect(`https://example.github.io/risk-management-simulator/prop-firm/#s=${v}`.length).toBeLessThanOrEqual(2000);
  });
});
