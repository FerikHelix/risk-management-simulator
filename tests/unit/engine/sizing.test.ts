import { describe, expect, it } from 'vitest';
import { sizeTrade, targetRisk, tradeCost, type Sized } from '../../../src/engine/sizing.ts';
import { DEFAULT_INSTRUMENT } from '../../../src/engine/defaults.ts';
import type { AccountState, Gate, InstrumentConfig, SizingConfig } from '../../../src/engine/types.ts';
import { simulateRange } from '../../../src/engine/simulate.ts';
import { config, recorded, resetRecorded } from './helpers.ts';

const inst: InstrumentConfig = { ...DEFAULT_INSTRUMENT };
const out = (): Sized => ({ lots: 0, realized: 0, skipped: false });
const acct = (over: Partial<AccountState> = {}): AccountState => ({
  startBalance: 100_000, balance: 100_000, peak: 100_000, day: 0, tradeIndex: 0,
  tradesToday: 0, tradesPerDay: 1, dayStartBalance: 100_000, ...over,
});
const gate = (over: Partial<Gate> = {}): Gate => ({ breachLevel: 0, dailyRoom: null, allowTrade: true, ...over });

describe('lot conversion', () => {
  it('rounds down to the lot step: $100 at 37 points and $10 per point is 0.27 lots, $99.90', () => {
    const s = sizeTrade(100, 37, inst, out());
    expect(s.lots).toBe(0.27);
    expect(s.realized).toBeCloseTo(99.9, 9);
    expect(s.skipped).toBe(false);
  });

  it('does not lose a step to floating point error', () => {
    // 1.00 lot at 30 points = $300; 300 / 300 must give exactly 1.00
    expect(sizeTrade(300, 30, inst, out()).lots).toBe(1);
    expect(sizeTrade(0.07 * 300, 30, inst, out()).lots).toBe(0.07);
  });

  it('uses the minimum lot under the useMin policy', () => {
    const s = sizeTrade(1, 50, inst, out());
    expect(s.lots).toBe(0.01);
    expect(s.realized).toBeCloseTo(5, 9);
  });

  it('skips the trade under the skip policy', () => {
    const s = sizeTrade(1, 50, { ...inst, minLotPolicy: 'skip' }, out());
    expect(s.skipped).toBe(true);
    expect(s.lots).toBe(0);
  });

  it('counts over-risk trades and skipped trades over a run', () => {
    // $10,000 at 0.01% = $1 target, minimum lot at 20 points risks $2: over target by 100%
    const sizing: SizingConfig = { base: { kind: 'pctBalance', pct: 0.0001 } };
    const useMin = simulateRange(config({ paths: 1, days: 10, sizing }), 0.5, 0, 1).paths[0];
    expect(useMin.overRiskTrades).toBe(10);
    expect(useMin.tradesSkipped).toBe(0);
    const skip = simulateRange(
      config({ paths: 1, days: 10, sizing, instrument: { ...inst, minLotPolicy: 'skip' } }), 0.5, 0, 1,
    ).paths[0];
    expect(skip.tradesSkipped).toBe(10);
    expect(skip.tradesTaken).toBe(0);
  });

  it('counts under-risk trades when rounding cuts more than 10%', () => {
    // target $3.50 at 20 points: 0.0175 lots rounds to 0.01 ($2), 43% under target
    const sizing: SizingConfig = { base: { kind: 'fixedCash', amount: 3.5 } };
    const p = simulateRange(config({ paths: 1, days: 5, sizing }), 0.5, 0, 1).paths[0];
    expect(p.underRiskTrades).toBe(5);
  });
});

describe('sizing bases', () => {
  it('sizes 20% of remaining room: $104,000 balance, $99,000 breach level gives $1,000', () => {
    const r = targetRisk({ base: { kind: 'pctRoom', pct: 0.2 } }, acct({ balance: 104_000, peak: 104_000 }), gate({ breachLevel: 99_000 }), 20, inst);
    expect(r).toBeCloseTo(1000, 9);
  });

  it('fixed lot risks more on wider stops: 1.00 lot at 20 and 60 points is $200 and $600', () => {
    const s: SizingConfig = { base: { kind: 'fixedLot', lots: 1 } };
    expect(targetRisk(s, acct(), gate(), 20, inst)).toBe(200);
    expect(targetRisk(s, acct(), gate(), 60, inst)).toBe(600);
    expect(sizeTrade(600, 60, inst, out()).realized).toBe(600);
  });

  it('applies fixed cash and percent of balance', () => {
    expect(targetRisk({ base: { kind: 'fixedCash', amount: 250 } }, acct(), gate(), 20, inst)).toBe(250);
    expect(targetRisk({ base: { kind: 'pctBalance', pct: 0.01 } }, acct({ balance: 50_000 }), gate(), 20, inst)).toBe(500);
  });

  it('halves risk at a 3.5% drawdown with 0.5 scaling at 3%', () => {
    const s: SizingConfig = { base: { kind: 'pctBalance', pct: 0.01 }, ddScaling: { thresholdPct: 0.03, factor: 0.5 } };
    expect(targetRisk(s, acct({ balance: 96_500, peak: 100_000 }), gate(), 20, inst)).toBeCloseTo(482.5, 9);
    expect(targetRisk(s, acct({ balance: 98_000, peak: 100_000 }), gate(), 20, inst)).toBeCloseTo(980, 9);
  });

  it('clamps to the minimum and maximum risk', () => {
    const s: SizingConfig = { base: { kind: 'pctBalance', pct: 0.01 }, minRisk: 300, maxRisk: 800 };
    expect(targetRisk(s, acct({ balance: 10_000 }), gate(), 20, inst)).toBe(300);
    expect(targetRisk(s, acct({ balance: 200_000 }), gate(), 20, inst)).toBe(800);
  });

  it('caps risk to the daily room divided by trades left today', () => {
    const s: SizingConfig = { base: { kind: 'pctBalance', pct: 0.01 }, capToDailyRoom: true };
    expect(targetRisk(s, acct({ tradesPerDay: 3, tradesToday: 1 }), gate({ dailyRoom: 1200 }), 20, inst)).toBe(600);
    expect(targetRisk(s, acct(), gate({ dailyRoom: null }), 20, inst)).toBe(1000);
  });

  it('uses a gate risk override in place of the sizing rule', () => {
    expect(targetRisk({ base: { kind: 'pctBalance', pct: 0.01 } }, acct(), gate({ riskOverride: 100 }), 20, inst)).toBe(100);
  });
});

describe('trade costs', () => {
  it('nets $291.50 from a $300 win on 0.50 lots with $7 commission and 1 point spread', () => {
    const costInst = { ...inst, commissionPerLot: 7, spreadSlippagePoints: 1 };
    expect(tradeCost(0.5, costInst)).toBeCloseTo(8.5, 9);
    resetRecorded();
    // 0.50 lots at 30 points = $150 risk; a 2R win grosses $300
    simulateRange(config({
      paths: 1, days: 1, instrument: costInst,
      edge: { winRate: 1, breakevenRate: 0, avgWinR: 2, lossR: 1, stopPoints: { min: 30, max: 30 }, tradesPerDay: 1 },
      sizing: { base: { kind: 'fixedLot', lots: 0.5 } },
      ruleset: { id: 'test-recorder', config: {} },
    }), 1, 0, 1);
    expect(recorded[0].trades[0].pnl).toBeCloseTo(291.5, 9);
  });
});
