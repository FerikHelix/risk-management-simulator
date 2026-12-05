/**
 * Shared engine contract. Frozen after setup-site-and-engine task group 1.
 * Changes need sign-off from the owners of all three changes (see CONTRIBUTING.md).
 * Additive optional fields are allowed without migration; anything else is not.
 *
 * Units: every rate or percentage below is a fraction (0.01 = 1%) unless the name says otherwise.
 * Money is in account currency.
 */

export interface EdgeConfig {
  /** Share of trades that win, 0..1. Default 0.5. */
  winRate: number;
  /** Share of trades that close at breakeven, 0..1. Default 0. */
  breakevenRate: number;
  /** Average win as a multiple of the risk taken. Default 1.5. */
  avgWinR: number;
  /** Loss as a multiple of the risk taken. Default 1. */
  lossR: number;
  /** Stop distance in price points, drawn uniformly per trade. Default { min: 20, max: 20 }. */
  stopPoints: { min: number; max: number };
  /** Trades per day, integer. Default 1. */
  tradesPerDay: number;
}

export interface InstrumentConfig {
  kind: 'forex' | 'cfd' | 'futures' | 'crypto';
  /** Value of a one-point move for one lot, in account currency. */
  valuePerPointPerLot: number;
  /** Default 0.01. */
  lotStep: number;
  /** Default 0.01. */
  minLot: number;
  /** Commission per lot, round turn. */
  commissionPerLot: number;
  /** Spread plus slippage per trade, in points. */
  spreadSlippagePoints: number;
  /** What to do when the computed size is below the minimum lot. Default 'useMin'. */
  minLotPolicy: 'useMin' | 'skip';
}

export type SizingBase =
  | { kind: 'fixedLot'; lots: number }
  | { kind: 'fixedCash'; amount: number }
  | { kind: 'pctBalance'; pct: number }
  /** Fraction of (balance - breachLevel). */
  | { kind: 'pctRoom'; pct: number };

export interface SizingConfig {
  base: SizingBase;
  /** Currency clamps on the target risk. */
  minRisk?: number;
  maxRisk?: number;
  /** Multiply target risk by `factor` while drawdown from peak is at or beyond `thresholdPct`. */
  ddScaling?: { thresholdPct: number; factor: number };
  /** Cap risk at dailyRoom / tradesLeftToday when the ruleset reports a daily room. */
  capToDailyRoom?: boolean;
}

export interface AccountState {
  startBalance: number;
  balance: number;
  /** Highest balance so far, shifted by any cash flow a ruleset applies through setBalance. */
  peak: number;
  /** 0-based day index. */
  day: number;
  /** Count of trades taken so far on this path. */
  tradeIndex: number;
  tradesToday: number;
  /** Trade slots per day (EdgeConfig.tradesPerDay). */
  tradesPerDay: number;
  dayStartBalance: number;
}

export interface Gate {
  breachLevel: number;
  /** Currency the account can still lose today before a daily breach; null when there is no daily limit. */
  dailyRoom: number | null;
  allowTrade: boolean;
  /** Fixed target risk for this trade, bypassing the sizing rule (e.g. minimum-day holding trades). */
  riskOverride?: number;
}

export type EngineEvent = {
  type: string;
  terminal: boolean;
  data?: Record<string, number>;
  /** Cash flow, e.g. a payout withdrawal. Applied after the event is recorded. */
  setBalance?: number;
  /** peak := balance after the event. */
  resetPeak?: boolean;
};

export interface TradeRecord {
  /** Net of costs. */
  pnl: number;
  riskTarget: number;
  riskRealized: number;
  lots: number;
  outcome: 'win' | 'loss' | 'be';
  balanceBefore: number;
}

export interface RuleSet<C = unknown, S = unknown> {
  id: string;
  init(cfg: C, acct: AccountState): S;
  beforeTrade(s: S, acct: AccountState): Gate;
  /** `aux` returns uniform [0, 1) draws from the path's aux stream. */
  afterTrade(s: S, acct: AccountState, t: TradeRecord, aux: () => number): EngineEvent[];
  endOfDay(s: S, acct: AccountState): EngineEvent[];
}

export interface SimConfig {
  startBalance: number;
  days: number;
  paths: number;
  seed: number;
  edge: EdgeConfig;
  instrument: InstrumentConfig;
  sizing: SizingConfig;
  /** Looked up in the ruleset registry inside the worker. */
  ruleset: { id: string; config: unknown };
  stressTest?: boolean;
}

export interface RecordedEvent extends EngineEvent {
  day: number;
  trade: number;
  /** Balance at the moment the event was recorded, before any setBalance. */
  balance: number;
}

export interface PathSummary {
  finalBalance: number;
  maxDdAbs: number;
  maxDdPct: number;
  longestLosingStreak: number;
  tradesTaken: number;
  tradesSkipped: number;
  /** Trades whose realized risk exceeded target by more than 10%. */
  overRiskTrades: number;
  /** Trades whose realized risk fell short of target by more than 10%. */
  underRiskTrades: number;
  /** Realized risk / balance before the trade, over trades taken. All 0 when no trade was taken. */
  realizedRiskPct: { min: number; median: number; max: number };
  events: RecordedEvent[];
}

export interface Bands {
  p5: Float32Array;
  p25: Float32Array;
  p50: Float32Array;
  p75: Float32Array;
  p95: Float32Array;
}

export interface SimResult {
  config: SimConfig;
  paths: PathSummary[];
  /** Balance at the end of each day, `days + 1` points starting at startBalance. */
  bands: Bands;
  durationMs: number;
  variants?: { label: string; result: SimResult }[];
}

export type ProgressFn = (fraction: number) => void;
