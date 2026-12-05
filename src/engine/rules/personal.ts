import type { AccountState, EngineEvent, Gate, RuleSet } from '../types.ts';

export interface PersonalConfig {
  /** Ruin level as a fraction of the starting balance. Default 0.5. */
  ruinPct?: number;
}

interface PersonalState {
  gate: Gate;
}

const NONE: EngineEvent[] = [];

/** Personal account: the only rule is a ruin level, which is also the breach level for room-based sizing. */
export const personalRuleset: RuleSet<PersonalConfig | undefined, PersonalState> = {
  id: 'personal',
  init(cfg, acct: AccountState) {
    const ruinPct = cfg?.ruinPct ?? 0.5;
    return { gate: { breachLevel: acct.startBalance * ruinPct, dailyRoom: null, allowTrade: true } };
  },
  beforeTrade(s) {
    return s.gate;
  },
  afterTrade(s, acct) {
    if (acct.balance <= s.gate.breachLevel) {
      return [{ type: 'ruin', terminal: true }];
    }
    return NONE;
  },
  endOfDay() {
    return NONE;
  },
};
