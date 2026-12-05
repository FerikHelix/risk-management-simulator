import { DEFAULT_EDGE, DEFAULT_INSTRUMENT, type EdgeConfig, type InstrumentConfig } from '../../engine/index.ts';

export const METHOD_IDS = ['fixedLot', 'fixedCash', 'pctBalance', 'pctRoom', 'stepDown'] as const;
export type MethodId = (typeof METHOD_IDS)[number];

/** Drawdown limit: at most `maxShare` of paths may reach a drawdown of `depth` or deeper. */
export interface Goal {
  depth: number;
  maxShare: number;
}

/** The parameter each method uses when "Match starting risk" is off. */
export interface ManualParams {
  fixedLot: number;
  fixedCash: number;
  pctBalance: number;
  pctRoom: number;
  stepDown: number;
}

/** Everything the sizing tool needs to reproduce a run. Stored in drafts, saved scenarios and links. */
export interface SizingScenario {
  startBalance: number;
  /** Risk per trade as a fraction of the starting balance. */
  riskPct: number;
  days: number;
  paths: number;
  seed: number;
  /** Ruin level as a fraction of the starting balance. */
  ruinPct: number;
  instrument: InstrumentConfig;
  edge: EdgeConfig;
  stepDown: { thresholdPct: number; factor: number };
  goal: Goal;
  matchStart: boolean;
  manual: ManualParams;
  enabled: Record<MethodId, boolean>;
  stress: boolean;
}

export const SCENARIO_VERSION = 1;

export function defaultScenario(): SizingScenario {
  return {
    startBalance: 10_000,
    riskPct: 0.01,
    days: 250,
    paths: 5_000,
    seed: 7,
    ruinPct: 0.5,
    instrument: { ...DEFAULT_INSTRUMENT },
    edge: { ...DEFAULT_EDGE, stopPoints: { min: 15, max: 45 }, tradesPerDay: 1 },
    stepDown: { thresholdPct: 0.05, factor: 0.5 },
    goal: { depth: 0.2, maxShare: 0.05 },
    matchStart: true,
    manual: { fixedLot: 0.33, fixedCash: 100, pctBalance: 0.01, pctRoom: 0.02, stepDown: 0.01 },
    enabled: { fixedLot: true, fixedCash: true, pctBalance: true, pctRoom: true, stepDown: true },
    stress: false,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min = -Infinity, max = Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** True when `d` is a complete, usable scenario at the current version. */
export function isSizingScenario(d: unknown): d is SizingScenario {
  if (!isObj(d)) return false;
  const { instrument: i, edge: e, stepDown: sd, goal: g, manual: m, enabled: en } = d;
  if (!num(d.startBalance, 1) || !num(d.riskPct, 0, 1) || !num(d.ruinPct, 0, 0.99)) return false;
  if (!Number.isInteger(d.days) || !num(d.days, 1, 5000) || !Number.isInteger(d.paths) || !num(d.paths, 1, 100_000)) return false;
  if (!Number.isInteger(d.seed) || typeof d.matchStart !== 'boolean' || typeof d.stress !== 'boolean') return false;
  if (!isObj(i) || !['forex', 'cfd', 'futures', 'crypto'].includes(i.kind as string)) return false;
  if (!num(i.valuePerPointPerLot, 0) || !num(i.lotStep, 0) || !num(i.minLot, 0)) return false;
  if (!num(i.commissionPerLot, 0) || !num(i.spreadSlippagePoints, 0) || !['useMin', 'skip'].includes(i.minLotPolicy as string)) return false;
  if (!isObj(e) || !num(e.winRate, 0, 1) || !num(e.breakevenRate, 0, 1) || !num(e.avgWinR, 0) || !num(e.lossR, 0)) return false;
  if (!isObj(e.stopPoints) || !num(e.stopPoints.min, 0) || !num(e.stopPoints.max, 0)) return false;
  if (!Number.isInteger(e.tradesPerDay) || !num(e.tradesPerDay, 1, 100)) return false;
  if (!isObj(sd) || !num(sd.thresholdPct, 0, 1) || !num(sd.factor, 0, 1)) return false;
  if (!isObj(g) || !num(g.depth, 0, 1) || !num(g.maxShare, 0, 1)) return false;
  if (!isObj(m) || !METHOD_IDS.every((k) => num(m[k], 0))) return false;
  if (!isObj(en) || !METHOD_IDS.every((k) => typeof en[k] === 'boolean')) return false;
  return true;
}
