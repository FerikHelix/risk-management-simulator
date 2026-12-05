import type { AccountState, EngineEvent, Gate, RuleSet, TradeRecord } from '../../../engine/index.ts';
import { dailyBreachLevel, dailyStopHit, type DailyConfig, type Measure } from './daily.ts';
import { breachLevel, createDrawdown, lockNow, onDayEnd, onEquityHigh, type DrawdownConfig, type DrawdownState } from './drawdown.ts';
import { excursionR, tradeExtremes, type ExcursionConfig } from './excursion.ts';

/** Event types the prop rulesets record. Breach and time-limit events end the path. */
export const EV = {
  pass: 'pass',
  daily: 'breach-daily',
  max: 'breach-max',
  both: 'breach-both',
  time: 'time-limit',
  payout: 'payout',
} as const;

/** Rules in currency, resolved from the user's settings before the run (plain data, sent to workers). */
export interface LimitsConfig {
  start: number;
  daily: DailyConfig | null;
  /** What the limits are checked against: equity (open trades count) or closed balance. */
  measure: Measure;
  drawdown: DrawdownConfig;
  minDays: number;
  /** Largest single-day profit as a share of total profit; null when the rule is off. */
  consistency: number | null;
  /** Most trades taken per day. */
  tradeCap: number;
  /** Trader's own daily stop, as a realized loss in currency; null when off. */
  dailyStop: number | null;
  excursions: ExcursionConfig;
}

export interface PhaseConfig extends LimitsConfig {
  targetLevel: number;
  /** Trading-day limit; null means none (the run length is the simulation cap). */
  timeLimit: number | null;
  /** Fixed risk for holding trades while waiting for the minimum days. */
  holdRisk: number;
}

export interface FundedConfig extends LimitsConfig {
  split: number;
  payoutEvery: number;
  minPayout: number;
  buffer: number;
  lockAfterPayout: boolean;
}

const EPS = 1e-7;
const NONE: EngineEvent[] = [];

interface Core {
  dd: DrawdownState;
  gate: Gate;
  tradingDays: number;
  /** Largest single-day profit in the current consistency window. */
  maxDayProfit: number;
  /** Balance the consistency window started from. */
  windowStart: number;
}

function coreInit(cfg: LimitsConfig): Core {
  return {
    dd: createDrawdown(cfg.drawdown),
    gate: { breachLevel: 0, dailyRoom: null, allowTrade: true },
    tradingDays: 0,
    maxDayProfit: 0,
    windowStart: cfg.start,
  };
}

/** Fills the shared gate fields: breach level, daily room, trade cap and the daily stop. */
function coreGate(cfg: LimitsConfig, c: Core, acct: AccountState): Gate {
  const g = c.gate;
  g.breachLevel = breachLevel(c.dd);
  const dLevel = dailyBreachLevel(cfg.daily, acct.dayStartBalance);
  g.dailyRoom = dLevel === null ? null : acct.balance - dLevel;
  g.allowTrade = acct.tradesToday < cfg.tradeCap && !dailyStopHit(cfg.dailyStop, acct.dayStartBalance, acct.balance);
  g.riskOverride = undefined;
  return g;
}

/**
 * Checks one closed trade against the daily and maximum loss, in the order the price moved: a losing
 * trade's favourable move raises an intraday trailing level before the stop is hit; a winning trade's
 * adverse move is checked before its close raises the level. Returns the breach event, if any.
 */
function coreAfterTrade(cfg: LimitsConfig, c: Core, acct: AccountState, t: TradeRecord, aux: () => number): EngineEvent | null {
  const exc = excursionR(aux(), t.outcome, cfg.excursions);
  const { high, low } = tradeExtremes(t, exc, cfg.measure);
  if (t.outcome === 'loss') onEquityHigh(c.dd, high);
  const dLevel = dailyBreachLevel(cfg.daily, acct.dayStartBalance);
  const daily = dLevel !== null && low <= dLevel + EPS;
  const max = low <= breachLevel(c.dd) + EPS;
  if (t.outcome !== 'loss') onEquityHigh(c.dd, high);
  if (!daily && !max) return null;
  const type = daily && max ? EV.both : daily ? EV.daily : EV.max;
  // an equity breach mid-trade closes the account at that equity, not at the later close
  return { type, terminal: true, ...(low < acct.balance - EPS ? { setBalance: low } : {}) };
}

/** End-of-day bookkeeping shared by both stages. */
function coreDayEnd(c: Core, acct: AccountState): void {
  if (acct.tradesToday > 0) c.tradingDays++;
  const dayProfit = acct.balance - acct.dayStartBalance;
  if (dayProfit > c.maxDayProfit) c.maxDayProfit = dayProfit;
  onDayEnd(c.dd, acct.balance);
}

/** True when the largest day is no more than `share` of the profit made in the current window. */
export function consistent(share: number | null, maxDayProfit: number, profit: number): boolean {
  if (share === null) return true;
  return profit > 0 && maxDayProfit <= share * profit + EPS;
}

// ---------------------------------------------------------------------------------------------------
// Evaluation phase

interface PhaseState extends Core {
  cfg: PhaseConfig;
}

export const propPhaseRuleset: RuleSet<PhaseConfig, PhaseState> = {
  id: 'propPhase',
  init(cfg) {
    return { ...coreInit(cfg), cfg };
  },
  beforeTrade(s, acct) {
    const g = coreGate(s.cfg, s, acct);
    if (!g.allowTrade || acct.balance < s.cfg.targetLevel - EPS) return g;
    // target reached: count today as a trading day if a trade has been taken
    const daysSoFar = s.tradingDays + (acct.tradesToday > 0 ? 1 : 0);
    if (daysSoFar < s.cfg.minDays) {
      // holding mode: one small trade per day until the minimum days are met
      g.allowTrade = acct.tradesToday === 0;
      g.riskOverride = s.cfg.holdRisk;
    } else if (
      consistent(s.cfg.consistency, Math.max(s.maxDayProfit, acct.balance - acct.dayStartBalance), acct.balance - s.windowStart)
    ) {
      // target and days met: stop for the day and pass at the close
      g.allowTrade = false;
    }
    // otherwise the consistency rule defers the pass and trading continues under normal sizing
    return g;
  },
  afterTrade(s, acct, t, aux) {
    const ev = coreAfterTrade(s.cfg, s, acct, t, aux);
    return ev ? [ev] : NONE;
  },
  endOfDay(s, acct) {
    coreDayEnd(s, acct);
    const { cfg } = s;
    if (
      acct.balance >= cfg.targetLevel - EPS &&
      s.tradingDays >= cfg.minDays &&
      consistent(cfg.consistency, s.maxDayProfit, acct.balance - s.windowStart)
    ) {
      return [{ type: EV.pass, terminal: true, data: { tradingDays: s.tradingDays } }];
    }
    if (cfg.timeLimit !== null && acct.day + 1 >= cfg.timeLimit) {
      return [{ type: EV.time, terminal: true }];
    }
    return NONE;
  },
};

// ---------------------------------------------------------------------------------------------------
// Funded stage

interface FundedState extends Core {
  cfg: FundedConfig;
  sincePayout: number;
  payouts: number;
}

export const propFundedRuleset: RuleSet<FundedConfig, FundedState> = {
  id: 'propFunded',
  init(cfg) {
    return { ...coreInit(cfg), cfg, sincePayout: 0, payouts: 0 };
  },
  beforeTrade(s, acct) {
    return coreGate(s.cfg, s, acct);
  },
  afterTrade(s, acct, t, aux) {
    const ev = coreAfterTrade(s.cfg, s, acct, t, aux);
    return ev ? [ev] : NONE;
  },
  endOfDay(s, acct) {
    coreDayEnd(s, acct);
    const { cfg } = s;
    if (acct.tradesToday > 0) s.sincePayout++;
    // a payout becomes due after each interval and stays due until the minimum and consistency allow it
    if (s.sincePayout < cfg.payoutEvery || s.tradingDays < cfg.minDays) return NONE;
    const withdrawable = acct.balance - cfg.start - cfg.buffer;
    if (withdrawable <= 0 || withdrawable < cfg.minPayout - EPS) return NONE;
    if (!consistent(cfg.consistency, s.maxDayProfit, acct.balance - s.windowStart)) return NONE;
    const after = acct.balance - withdrawable;
    s.payouts++;
    s.sincePayout = 0;
    s.maxDayProfit = 0;
    s.windowStart = after;
    if (cfg.lockAfterPayout && s.payouts === 1) lockNow(s.dd);
    return [{ type: EV.payout, terminal: false, setBalance: after, data: { gross: withdrawable, trader: withdrawable * cfg.split } }];
  },
};
