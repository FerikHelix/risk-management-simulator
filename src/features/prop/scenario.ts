import type { EdgeConfig, InstrumentConfig } from '../../engine/index.ts';
import type { DailyBasis, Measure } from './rules/daily.ts';
import type { DrawdownStyle } from './rules/drawdown.ts';
import type { ExcursionConfig } from './rules/excursion.ts';

export type Amount = { kind: 'pct' | 'amount'; value: number };

/** Rules shared by evaluation phases and the funded stage, as the user enters them. */
export interface LimitRules {
  size: number;
  daily: { enabled: boolean; pct: number; basis: DailyBasis };
  /** Measure for both limits: equity (open trades count) or closed balance. */
  measure: Measure;
  maxLoss: Amount & { style: DrawdownStyle; lockAtStart: boolean };
  minDays: number;
  consistency: { enabled: boolean; maxShare: number };
}

export interface PhaseRules extends LimitRules {
  target: Amount;
  /** Trading days; null for no time limit. */
  timeLimit: number | null;
}

export interface FundedRules extends LimitRules {
  split: number;
  payoutEvery: number;
  minPayout: number;
  buffer: number;
  lockAfterPayout: boolean;
  horizon: number;
}

export type SizingBasis = 'room' | 'balance' | 'cash';

export interface RiskRange {
  from: number;
  to: number;
  step: number;
}

export interface PropScenario {
  template: string;
  phases: PhaseRules[];
  funded: FundedRules;
  fee: number;
  refund: boolean;
  attempts: number;
  basis: SizingBasis;
  capToDailyRoom: boolean;
  /** Trader's own daily stop as a share of account size; null when off. */
  dailyStop: number | null;
  tradeCap: number;
  /** Holding-trade risk as a share of account size. */
  holdRisk: number;
  excursions: ExcursionConfig;
  edge: EdgeConfig;
  instrument: InstrumentConfig;
  grid: { eval: RiskRange; funded: RiskRange };
  /** Risk pair for a single full run. */
  manual: { evalRisk: number; fundedRisk: number };
  paths: number;
  seed: number;
}

export const SCENARIO_VERSION = 1;
/** Simulation cap for a phase with no time limit. */
export const PHASE_CAP_DAYS = 120;
/** Paths per config in the optimizer grid. */
export const GRID_PATHS = 2_000;
/** Paths per config in a single full run. */
export const FULL_PATHS = 5_000;

export function amountOf(a: Amount, size: number): number {
  return a.kind === 'pct' ? a.value * size : a.value;
}

/** Switches a value between % of account and an amount, keeping the same money value. */
export function switchKind(a: Amount, kind: Amount['kind'], size: number): void {
  if (a.kind === kind) return;
  a.value = kind === 'amount' ? Math.round(a.value * size) : Number((a.value / size).toFixed(6));
  a.kind = kind;
}

/** Risk levels of a range, inclusive, rounded to avoid floating-point drift. */
export function levels(r: RiskRange): number[] {
  if (!(r.step > 0) || r.to < r.from) return [];
  const n = Math.floor((r.to - r.from) / r.step + 1e-9) + 1;
  return Array.from({ length: Math.min(n, 20) }, (_, i) => Number((r.from + i * r.step).toFixed(6)));
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min = -Infinity, max = Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const int = (v: unknown, min: number, max: number) => Number.isInteger(v) && num(v, min, max);
const bool = (v: unknown) => typeof v === 'boolean';
const amount = (v: unknown) => isObj(v) && (v.kind === 'pct' || v.kind === 'amount') && num(v.value, 0);

function isLimits(r: unknown): r is LimitRules {
  if (!isObj(r) || !num(r.size, 1)) return false;
  const { daily: d, maxLoss: m, consistency: c } = r;
  if (!isObj(d) || !bool(d.enabled) || !num(d.pct, 0, 1) || !['initial', 'dayStart'].includes(d.basis as string)) return false;
  if (!['equity', 'balance'].includes(r.measure as string)) return false;
  if (!amount(m) || !['static', 'eod', 'intraday'].includes((m as Record<string, unknown>).style as string)) return false;
  if (!bool((m as Record<string, unknown>).lockAtStart)) return false;
  if (!int(r.minDays, 0, 1000) || !isObj(c) || !bool(c.enabled) || !num(c.maxShare, 0, 1)) return false;
  return true;
}

function isPhase(r: unknown): r is PhaseRules {
  return isLimits(r) && amount((r as PhaseRules).target) && ((r as PhaseRules).timeLimit === null || int((r as PhaseRules).timeLimit, 1, 1000));
}

function isFunded(r: unknown): r is FundedRules {
  if (!isLimits(r)) return false;
  const f = r as FundedRules;
  return num(f.split, 0, 1) && int(f.payoutEvery, 1, 1000) && num(f.minPayout, 0) && num(f.buffer, 0) && bool(f.lockAfterPayout) && int(f.horizon, 1, 2000);
}

const isRange = (r: unknown) => isObj(r) && num(r.from, 0, 1) && num(r.to, 0, 1) && num(r.step, 0.0001, 1);

/** True when `d` is a complete, usable scenario at the current version. */
export function isPropScenario(d: unknown): d is PropScenario {
  if (!isObj(d) || typeof d.template !== 'string') return false;
  if (!Array.isArray(d.phases) || d.phases.length < 1 || d.phases.length > 2 || !d.phases.every(isPhase)) return false;
  if (!isFunded(d.funded) || !num(d.fee, 0) || !bool(d.refund) || !int(d.attempts, 1, 20)) return false;
  if (!['room', 'balance', 'cash'].includes(d.basis as string) || !bool(d.capToDailyRoom)) return false;
  if (!(d.dailyStop === null || num(d.dailyStop, 0, 1)) || !int(d.tradeCap, 1, 100) || !num(d.holdRisk, 0, 1)) return false;
  const x = d.excursions;
  if (!isObj(x) || !num(x.loserMfeR, 0, 10) || !num(x.winnerMaeR, 0, 10)) return false;
  const e = d.edge;
  if (!isObj(e) || !num(e.winRate, 0, 1) || !num(e.breakevenRate, 0, 1) || !num(e.avgWinR, 0) || !num(e.lossR, 0)) return false;
  if (!isObj(e.stopPoints) || !num(e.stopPoints.min, 0) || !num(e.stopPoints.max, 0) || !int(e.tradesPerDay, 1, 100)) return false;
  const i = d.instrument;
  if (!isObj(i) || !['forex', 'cfd', 'futures', 'crypto'].includes(i.kind as string) || !num(i.valuePerPointPerLot, 0)) return false;
  if (!num(i.lotStep, 0) || !num(i.minLot, 0) || !num(i.commissionPerLot, 0) || !num(i.spreadSlippagePoints, 0)) return false;
  if (!['useMin', 'skip'].includes(i.minLotPolicy as string)) return false;
  if (!isObj(d.grid) || !isRange(d.grid.eval) || !isRange(d.grid.funded)) return false;
  if (!isObj(d.manual) || !num(d.manual.evalRisk, 0, 1) || !num(d.manual.fundedRisk, 0, 1)) return false;
  return int(d.paths, 100, 50_000) && int(d.seed, 0, 4294967295);
}
