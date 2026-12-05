import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  AccountState, Bands, EdgeConfig, EngineEvent, Gate, InstrumentConfig, PathSummary, ProgressFn,
  RecordedEvent, RuleSet, SimConfig, SimResult, SizingBase, SizingConfig, TradeRecord,
} from '../../src/engine/index.ts';
import { DEFAULT_EDGE, DEFAULT_INSTRUMENT, runBatch, runSimulation } from '../../src/engine/index.ts';

const cfg: SimConfig = {
  startBalance: 10_000, days: 10, paths: 3, seed: 1,
  edge: DEFAULT_EDGE, instrument: DEFAULT_INSTRUMENT,
  sizing: { base: { kind: 'pctBalance', pct: 0.01 } },
  ruleset: { id: 'personal', config: {} },
};

describe('engine contract', () => {
  it('exports every contract type', () => {
    expectTypeOf<EdgeConfig['winRate']>().toBeNumber();
    expectTypeOf<InstrumentConfig['minLotPolicy']>().toEqualTypeOf<'useMin' | 'skip'>();
    expectTypeOf<SizingBase['kind']>().toEqualTypeOf<'fixedLot' | 'fixedCash' | 'pctBalance' | 'pctRoom'>();
    expectTypeOf<SizingConfig['capToDailyRoom']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<AccountState['peak']>().toBeNumber();
    expectTypeOf<Gate['riskOverride']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<EngineEvent['setBalance']>().toEqualTypeOf<number | undefined>();
    expectTypeOf<TradeRecord['outcome']>().toEqualTypeOf<'win' | 'loss' | 'be'>();
    expectTypeOf<RecordedEvent['day']>().toBeNumber();
    expectTypeOf<PathSummary['realizedRiskPct']['median']>().toBeNumber();
    expectTypeOf<Bands['p50']>().toEqualTypeOf<Float32Array>();
    expectTypeOf<SimResult['variants']>().toEqualTypeOf<{ label: string; result: SimResult }[] | undefined>();
    expectTypeOf<ProgressFn>().parameter(0).toBeNumber();
    expectTypeOf<RuleSet['afterTrade']>().parameter(3).toEqualTypeOf<() => number>();
  });

  it('returns correctly shaped results', async () => {
    const r = await runSimulation(cfg);
    expect(r.paths).toHaveLength(3);
    expect(r.bands.p50).toHaveLength(11);
    const batch = await runBatch([cfg, { ...cfg, paths: 2 }]);
    expect(batch.map((b) => b.paths.length)).toEqual([3, 2]);
  });
});
