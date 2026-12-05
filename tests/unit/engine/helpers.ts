import type { AccountState, EngineEvent, Gate, RuleSet, SimConfig, TradeRecord } from '../../../src/engine/types.ts';
import { DEFAULT_EDGE, DEFAULT_INSTRUMENT } from '../../../src/engine/defaults.ts';
import { registerRuleset } from '../../../src/engine/rules/registry.ts';

export function config(over: Partial<SimConfig> = {}): SimConfig {
  return {
    startBalance: 10_000,
    days: 50,
    paths: 20,
    seed: 42,
    edge: { ...DEFAULT_EDGE },
    instrument: { ...DEFAULT_INSTRUMENT },
    sizing: { base: { kind: 'pctBalance', pct: 0.01 } },
    ruleset: { id: 'personal', config: { ruinPct: 0.5 } },
    ...over,
  };
}

/** Records every trade per path, keyed by the account's start balance (unique per test run). */
export const recorded: { trades: TradeRecord[]; acct: AccountState[] }[] = [];

interface RecState { idx: number; gate: Gate; script?: Script }
export interface Script {
  gate?: (acct: AccountState) => Partial<Gate>;
  after?: (acct: AccountState, t: TradeRecord, aux: () => number) => EngineEvent[];
}
export const scripts: Record<string, Script> = {};

export const recorder: RuleSet<{ script?: string } | undefined, RecState> = {
  id: 'test-recorder',
  init(cfg) {
    recorded.push({ trades: [], acct: [] });
    return {
      idx: recorded.length - 1,
      gate: { breachLevel: 0, dailyRoom: null, allowTrade: true },
      script: cfg?.script ? scripts[cfg.script] : undefined,
    };
  },
  beforeTrade(s, acct) {
    return { ...s.gate, ...(s.script?.gate?.(acct) ?? {}) };
  },
  afterTrade(s, acct, t, aux) {
    recorded[s.idx].trades.push({ ...t });
    recorded[s.idx].acct.push({ ...acct });
    return s.script?.after?.(acct, t, aux) ?? [];
  },
  endOfDay() {
    return [];
  },
};
registerRuleset(recorder);

export function resetRecorded() {
  recorded.length = 0;
}
