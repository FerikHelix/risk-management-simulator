import type { AccountState, TradeRecord } from '../../../src/engine/types.ts';
import type { FundedConfig, PhaseConfig, LimitsConfig } from '../../../src/features/prop/rules/rulesets.ts';

export function acct(over: Partial<AccountState> = {}): AccountState {
  return {
    startBalance: 100_000, balance: 100_000, peak: 100_000, day: 0, tradeIndex: 0, tradesToday: 0, tradesPerDay: 1,
    dayStartBalance: 100_000, ...over,
  };
}

export function limits(over: Partial<LimitsConfig> = {}): LimitsConfig {
  return {
    start: 100_000,
    daily: null,
    measure: 'equity',
    drawdown: { style: 'static', amount: 10_000, start: 100_000, lockLevel: null },
    minDays: 0,
    consistency: null,
    tradeCap: 10,
    dailyStop: null,
    excursions: { loserMfeR: 0.3, winnerMaeR: 0.4 },
    ...over,
  };
}

export function phase(over: Partial<PhaseConfig> = {}): PhaseConfig {
  return { ...limits(), targetLevel: 108_000, timeLimit: null, holdRisk: 100, ...over };
}

export function funded(over: Partial<FundedConfig> = {}): FundedConfig {
  return { ...limits(), split: 0.8, payoutEvery: 10, minPayout: 100, buffer: 0, lockAfterPayout: false, ...over };
}

/** Applies a closed trade to the account the way the engine does, and returns its record. */
export function trade(a: AccountState, outcome: TradeRecord['outcome'], pnl: number, risk = 1000): TradeRecord {
  const t: TradeRecord = { pnl, riskTarget: risk, riskRealized: risk, lots: 1, outcome, balanceBefore: a.balance };
  a.balance += pnl;
  a.tradeIndex++;
  a.tradesToday++;
  return t;
}

export function newDay(a: AccountState, day: number): void {
  a.day = day;
  a.tradesToday = 0;
  a.dayStartBalance = a.balance;
}

/** An aux stream that returns the given draws in order. */
export const draws = (...us: number[]) => {
  let i = 0;
  return () => us[i++ % us.length];
};
