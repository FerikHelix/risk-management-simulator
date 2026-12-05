import { describe, expect, it } from 'vitest';
import { breachLevel, createDrawdown, lockNow, onDayEnd, onEquityHigh } from '../../../src/features/prop/rules/drawdown.ts';
import { dailyBreachLevel, dailyStopHit } from '../../../src/features/prop/rules/daily.ts';
import { excursionR, tradeExtremes } from '../../../src/features/prop/rules/excursion.ts';
import { EV, propFundedRuleset, propPhaseRuleset } from '../../../src/features/prop/rules/rulesets.ts';
import { targetRisk } from '../../../src/engine/sizing.ts';
import { DEFAULT_INSTRUMENT } from '../../../src/engine/defaults.ts';
import { AUX_STREAM, pathRng } from '../../../src/engine/rng.ts';
import { acct, draws, funded, limits, newDay, phase, trade } from './helpers.ts';

describe('drawdown styles', () => {
  it('static: $100,000 with 10% breaches at $90,000 even after rising to $106,000', () => {
    const s = createDrawdown({ style: 'static', amount: 10_000, start: 100_000, lockLevel: null });
    onEquityHigh(s, 106_000);
    onDayEnd(s, 106_000);
    expect(breachLevel(s)).toBe(90_000);

    const cfg = phase({ targetLevel: 1e9 });
    const st = propPhaseRuleset.init(cfg, acct());
    const a = acct({ balance: 106_000, dayStartBalance: 106_000 });
    expect(propPhaseRuleset.afterTrade(st, a, trade(a, 'loss', -15_000, 15_000), draws(0))).toEqual([]);
    expect(a.balance).toBe(91_000);
    const ev = propPhaseRuleset.afterTrade(st, a, trade(a, 'loss', -1_000), draws(0));
    expect(a.balance).toBe(90_000);
    expect(ev).toEqual([{ type: EV.max, terminal: true }]);
  });

  it('trailing end of day: $104,000 intraday and $103,000 close keeps $95,000 on day 1, then $98,000', () => {
    const s = createDrawdown({ style: 'eod', amount: 5_000, start: 100_000, lockLevel: null });
    onEquityHigh(s, 104_000);
    expect(breachLevel(s)).toBe(95_000);
    onDayEnd(s, 103_000);
    expect(breachLevel(s)).toBe(98_000);
    onDayEnd(s, 101_000); // never moves down
    expect(breachLevel(s)).toBe(98_000);
  });

  it('trailing intraday: a +0.3R move on a losing $1,000 trade from a $102,000 peak lifts the level to $97,300', () => {
    const cfg = phase({
      targetLevel: 1e9,
      drawdown: { style: 'intraday', amount: 5_000, start: 100_000, lockLevel: null },
    });
    const st = propPhaseRuleset.init(cfg, acct());
    onEquityHigh(st.dd, 102_000);
    const a = acct({ balance: 102_000, dayStartBalance: 102_000 });
    // u = 0.5 gives 0.5 × 2 × 0.3R = 0.3R
    const ev = propPhaseRuleset.afterTrade(st, a, trade(a, 'loss', -1_000), draws(0.5));
    expect(ev).toEqual([]);
    expect(breachLevel(st.dd)).toBeCloseTo(97_300, 6);
    expect(a.balance).toBe(101_000);
  });

  it('trailing until locked: a $2,000 trail locks at the $100,000 start once the peak reaches $102,000', () => {
    for (const style of ['eod', 'intraday'] as const) {
      const s = createDrawdown({ style, amount: 2_000, start: 100_000, lockLevel: 100_000 });
      expect(breachLevel(s)).toBe(98_000);
      onEquityHigh(s, 101_000);
      onDayEnd(s, 101_000);
      expect(breachLevel(s)).toBe(99_000);
      onEquityHigh(s, 102_000);
      onDayEnd(s, 102_000);
      expect(breachLevel(s)).toBe(100_000);
      onEquityHigh(s, 110_000);
      onDayEnd(s, 110_000);
      expect(breachLevel(s)).toBe(100_000);
    }
  });

  it('lockNow freezes a trailing level and leaves static alone', () => {
    const s = createDrawdown({ style: 'eod', amount: 5_000, start: 100_000, lockLevel: null });
    onDayEnd(s, 103_000);
    lockNow(s);
    onDayEnd(s, 120_000);
    expect(breachLevel(s)).toBe(98_000);
  });
});

describe('daily loss', () => {
  const win = () => {
    const a = acct({ balance: 95_700, dayStartBalance: 100_000 });
    const t = trade(a, 'win', 1_500);
    return { a, t };
  };
  // winnerMaeR 0.5 and u = 0.8 give an adverse move of 0.8R
  const exc = { loserMfeR: 0.3, winnerMaeR: 0.5 };
  const daily = { pct: 0.05, basis: 'initial' as const, initial: 100_000 };

  it('breaches on equity when a winning trade first moves 0.8R against $700 of room', () => {
    const st = propPhaseRuleset.init(phase({ daily, excursions: exc }), acct());
    const { a, t } = win();
    const ev = propPhaseRuleset.afterTrade(st, a, t, draws(0.8));
    expect(ev).toEqual([{ type: EV.daily, terminal: true, setBalance: 94_900 }]);
  });

  it('does not breach on the balance measure, and the win is booked', () => {
    const st = propPhaseRuleset.init(phase({ daily, excursions: exc, measure: 'balance' }), acct());
    const { a, t } = win();
    expect(propPhaseRuleset.afterTrade(st, a, t, draws(0.8))).toEqual([]);
    expect(a.balance).toBe(97_200);
  });

  it('uses the initial or day-start basis, and the trader stop', () => {
    expect(dailyBreachLevel({ pct: 0.05, basis: 'initial', initial: 100_000 }, 104_000)).toBe(99_000);
    expect(dailyBreachLevel({ pct: 0.05, basis: 'dayStart', initial: 100_000 }, 104_000)).toBe(98_800);
    expect(dailyBreachLevel(null, 104_000)).toBeNull();
    expect(dailyStopHit(2_000, 100_000, 98_000)).toBe(true);
    expect(dailyStopHit(2_000, 100_000, 98_500)).toBe(false);
    expect(dailyStopHit(null, 100_000, 50_000)).toBe(false);
  });

  it('reports daily room and stops trading after the trader stop', () => {
    const cfg = phase({ daily, dailyStop: 1_500 });
    const st = propPhaseRuleset.init(cfg, acct());
    const a = acct({ balance: 98_000, dayStartBalance: 100_000, tradesToday: 1 });
    const g = propPhaseRuleset.beforeTrade(st, a);
    expect(g.dailyRoom).toBe(3_000);
    expect(g.breachLevel).toBe(90_000);
    expect(g.allowTrade).toBe(false);
  });
});

describe('excursions', () => {
  it('maps one draw to a favourable move on losses and an adverse move on wins', () => {
    const cfg = { loserMfeR: 0.3, winnerMaeR: 0.4 };
    expect(excursionR(0.5, 'loss', cfg)).toBeCloseTo(0.3, 12);
    expect(excursionR(0.5, 'win', cfg)).toBeCloseTo(0.4, 12);
    expect(excursionR(0.5, 'be', cfg)).toBe(0);
    const t = { pnl: -1000, riskTarget: 1000, riskRealized: 1000, lots: 1, outcome: 'loss' as const, balanceBefore: 100_000 };
    expect(tradeExtremes(t, 0.3, 'equity')).toEqual({ high: 100_300, low: 99_000 });
  });

  it('averages within 2% of the configured value over 100,000 aux draws', () => {
    const cfg = { loserMfeR: 0.3, winnerMaeR: 0.4 };
    const rng = pathRng(11, 0, AUX_STREAM);
    let loss = 0;
    let win = 0;
    const n = 100_000;
    for (let i = 0; i < n; i++) {
      loss += excursionR(rng(), 'loss', cfg);
      win += excursionR(rng(), 'win', cfg);
    }
    expect(Math.abs(loss / n - 0.3) / 0.3).toBeLessThan(0.02);
    expect(Math.abs(win / n - 0.4) / 0.4).toBeLessThan(0.02);
  });
});

describe('evaluation phase', () => {
  it('holds at 0.1% from day 3 after reaching the target on trading day 2, and passes at the end of day 4', () => {
    const cfg = phase({ minDays: 4, targetLevel: 108_000, holdRisk: 100 });
    const st = propPhaseRuleset.init(cfg, acct());
    const a = acct({ tradesPerDay: 3 });
    // day 1: +4,000
    newDay(a, 0);
    expect(propPhaseRuleset.beforeTrade(st, a)).toMatchObject({ allowTrade: true, riskOverride: undefined });
    propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 4_000), draws(0));
    expect(propPhaseRuleset.endOfDay(st, a)).toEqual([]);
    // day 2: +4,500 reaches the target; the rest of the day is not traded
    newDay(a, 1);
    propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 4_500), draws(0));
    expect(propPhaseRuleset.beforeTrade(st, a).allowTrade).toBe(false);
    expect(propPhaseRuleset.endOfDay(st, a)).toEqual([]);
    // days 3 and 4: one holding trade each
    for (const day of [2, 3]) {
      newDay(a, day);
      const g = propPhaseRuleset.beforeTrade(st, a);
      expect(g).toMatchObject({ allowTrade: true, riskOverride: 100 });
      propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 150, 100), draws(0));
      expect(propPhaseRuleset.beforeTrade(st, a).allowTrade).toBe(false);
      const ev = propPhaseRuleset.endOfDay(st, a);
      if (day === 2) expect(ev).toEqual([]);
      else expect(ev).toEqual([{ type: EV.pass, terminal: true, data: { tradingDays: 4 } }]);
    }
  });

  it('resumes normal sizing when holding trades take the balance back below the target', () => {
    const st = propPhaseRuleset.init(phase({ minDays: 4 }), acct());
    const a = acct({ balance: 108_050, dayStartBalance: 108_050 });
    expect(propPhaseRuleset.beforeTrade(st, a).riskOverride).toBe(100);
    propPhaseRuleset.afterTrade(st, a, trade(a, 'loss', -100, 100), draws(0));
    newDay(a, 1);
    expect(propPhaseRuleset.beforeTrade(st, a)).toMatchObject({ allowTrade: true, riskOverride: undefined });
  });

  it('defers the pass while one day is 55% of the profit under a 40% rule, and keeps trading normally', () => {
    const st = propPhaseRuleset.init(phase({ consistency: 0.4 }), acct());
    const a = acct();
    newDay(a, 0);
    propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 4_400), draws(0));
    propPhaseRuleset.endOfDay(st, a);
    newDay(a, 1);
    propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 3_600), draws(0));
    expect(a.balance).toBe(108_000);
    expect(propPhaseRuleset.endOfDay(st, a)).toEqual([]);
    newDay(a, 2);
    expect(propPhaseRuleset.beforeTrade(st, a)).toMatchObject({ allowTrade: true, riskOverride: undefined });
    // two more modest days bring the largest day under 40%
    propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 2_000), draws(0));
    propPhaseRuleset.endOfDay(st, a);
    newDay(a, 3);
    propPhaseRuleset.afterTrade(st, a, trade(a, 'win', 1_000), draws(0));
    expect(propPhaseRuleset.endOfDay(st, a)[0]?.type).toBe(EV.pass); // 4,400 / 11,000 = 40%
  });

  it('records one cause when a single loss breaks both the daily and the maximum loss', () => {
    const cfg = phase({ daily: { pct: 0.05, basis: 'initial', initial: 100_000 } });
    const st = propPhaseRuleset.init(cfg, acct());
    const a = acct({ balance: 91_000, dayStartBalance: 91_000 });
    const ev = propPhaseRuleset.afterTrade(st, a, trade(a, 'loss', -5_500, 5_500), draws(0));
    expect(ev).toEqual([{ type: EV.both, terminal: true }]);
  });

  it('fails with the time limit at the end of the last allowed day', () => {
    const st = propPhaseRuleset.init(phase({ timeLimit: 30 }), acct());
    const a = acct();
    newDay(a, 28);
    expect(propPhaseRuleset.endOfDay(st, a)).toEqual([]);
    newDay(a, 29);
    expect(propPhaseRuleset.endOfDay(st, a)).toEqual([{ type: EV.time, terminal: true }]);
  });

  it('caps trades per day', () => {
    const st = propPhaseRuleset.init(phase({ tradeCap: 2 }), acct());
    expect(propPhaseRuleset.beforeTrade(st, acct({ tradesToday: 1 })).allowTrade).toBe(true);
    expect(propPhaseRuleset.beforeTrade(st, acct({ tradesToday: 2 })).allowTrade).toBe(false);
  });
});

describe('funded stage', () => {
  const payoutDay = (cfg = funded(), balance = 106_000) => {
    const st = propFundedRuleset.init(cfg, acct({ startBalance: cfg.start, balance: cfg.start }));
    st.sincePayout = 9;
    const a = acct({ startBalance: cfg.start, balance, dayStartBalance: balance - 100, tradesToday: 1 });
    return { st, a, ev: propFundedRuleset.endOfDay(st, a) };
  };

  it('pays $4,800 of $6,000 at an 80% split; the balance returns to $100,000 and the static level stays $90,000', () => {
    const { st, ev } = payoutDay();
    expect(ev).toEqual([{ type: EV.payout, terminal: false, setBalance: 100_000, data: { gross: 6_000, trader: 4_800 } }]);
    expect(breachLevel(st.dd)).toBe(90_000);
  });

  it('sizes the next trade from the shrunk room: 10% of $10,000', () => {
    const { st } = payoutDay();
    const a = acct({ balance: 100_000 });
    const gate = propFundedRuleset.beforeTrade(st, a);
    expect(targetRisk({ base: { kind: 'pctRoom', pct: 0.1 } }, a, gate, 20, DEFAULT_INSTRUMENT)).toBe(1_000);
  });

  it('skips a payout of $80 under a $100 minimum and keeps it due', () => {
    const { st, ev } = payoutDay(funded(), 100_080);
    expect(ev).toEqual([]);
    const a = acct({ balance: 100_200, dayStartBalance: 100_080, tradesToday: 1 });
    expect(propFundedRuleset.endOfDay(st, a)[0]).toMatchObject({ type: EV.payout, data: { gross: 200 } });
  });

  it('keeps a $2,000 buffer: $53,500 withdraws $1,500 to $52,000 with the level locked at $50,000', () => {
    const cfg = funded({
      ...limits({ start: 50_000, drawdown: { style: 'eod', amount: 2_000, start: 50_000, lockLevel: 50_000 } }),
      buffer: 2_000,
    });
    const st = propFundedRuleset.init(cfg, acct({ startBalance: 50_000, balance: 50_000 }));
    st.sincePayout = 9;
    const a = acct({ startBalance: 50_000, balance: 53_500, dayStartBalance: 53_000, tradesToday: 1 });
    const ev = propFundedRuleset.endOfDay(st, a);
    expect(ev[0]).toMatchObject({ setBalance: 52_000, data: { gross: 1_500, trader: 1_200 } });
    expect(breachLevel(st.dd)).toBe(50_000);
  });

  it('locks a trailing level after the first payout when asked', () => {
    const cfg = funded({ drawdown: { style: 'eod', amount: 5_000, start: 100_000, lockLevel: null }, lockAfterPayout: true });
    const { st } = payoutDay(cfg);
    expect(breachLevel(st.dd)).toBe(101_000);
    onDayEnd(st.dd, 112_000);
    expect(breachLevel(st.dd)).toBe(101_000);
  });

  it('waits for the payout interval', () => {
    const cfg = funded();
    const st = propFundedRuleset.init(cfg, acct());
    const a = acct({ balance: 106_000, tradesToday: 1 });
    expect(propFundedRuleset.endOfDay(st, a)).toEqual([]);
  });
});
