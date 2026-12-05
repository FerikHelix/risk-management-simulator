import type { SimConfig, SizingConfig } from '../../engine/index.ts';
import { METHOD_IDS, type MethodId, type SizingScenario } from './scenario.ts';

export interface MethodPreset {
  id: MethodId;
  label: string;
  /** Categorical chart slot, 1-5, fixed per method so colours never change when methods are switched off. */
  slot: number;
}

export const METHODS: Record<MethodId, MethodPreset> = {
  fixedLot: { id: 'fixedLot', label: 'Fixed lot', slot: 1 },
  fixedCash: { id: 'fixedCash', label: 'Fixed cash risk', slot: 2 },
  pctBalance: { id: 'pctBalance', label: '% of balance', slot: 3 },
  pctRoom: { id: 'pctRoom', label: '% of remaining room', slot: 4 },
  stepDown: { id: 'stepDown', label: '% of balance with step-down', slot: 5 },
};

const EPS = 1e-6;

/** Rounds down to the lot step, with the same tolerance for floating-point error as the engine. */
export function floorToStep(x: number, step: number): number {
  const decimals = Math.max(0, Math.ceil(-Math.log10(step) - EPS));
  return Number((Math.floor(x / step + EPS) * step).toFixed(decimals));
}

export function midStop(s: SizingScenario): number {
  return (s.edge.stopPoints.min + s.edge.stopPoints.max) / 2;
}

/** Fixed lot size whose first-trade risk at the midpoint stop is `riskPct` of the starting balance. */
export function matchedLots(s: SizingScenario, riskPct = s.riskPct): number {
  const { lotStep, minLot, minLotPolicy, valuePerPointPerLot } = s.instrument;
  const lots = floorToStep((riskPct * s.startBalance) / (midStop(s) * valuePerPointPerLot), lotStep);
  if (lots < minLot - EPS) return minLotPolicy === 'useMin' ? minLot : 0;
  return lots;
}

/** The parameter each method would use; matched to `riskPct` when matching is on. */
export function methodParam(s: SizingScenario, id: MethodId, riskPct = s.riskPct, match = s.matchStart): number {
  if (!match) return s.manual[id];
  switch (id) {
    case 'fixedLot':
      return matchedLots(s, riskPct);
    case 'fixedCash':
      return riskPct * s.startBalance;
    case 'pctBalance':
    case 'stepDown':
      return riskPct;
    case 'pctRoom':
      // room at the start is start - ruin level, so pct·room = riskPct·start
      return riskPct / (1 - s.ruinPct);
  }
}

export function toSizing(s: SizingScenario, id: MethodId, riskPct = s.riskPct, match = s.matchStart): SizingConfig {
  const p = methodParam(s, id, riskPct, match);
  switch (id) {
    case 'fixedLot':
      return { base: { kind: 'fixedLot', lots: p } };
    case 'fixedCash':
      return { base: { kind: 'fixedCash', amount: p } };
    case 'pctBalance':
      return { base: { kind: 'pctBalance', pct: p } };
    case 'pctRoom':
      return { base: { kind: 'pctRoom', pct: p } };
    case 'stepDown':
      return { base: { kind: 'pctBalance', pct: p }, ddScaling: { ...s.stepDown } };
  }
}

export interface ConfigOptions {
  riskPct?: number;
  match?: boolean;
  paths?: number;
  stress?: boolean;
}

export function toSimConfig(s: SizingScenario, id: MethodId, o: ConfigOptions = {}): SimConfig {
  return {
    startBalance: s.startBalance,
    days: s.days,
    paths: o.paths ?? s.paths,
    seed: s.seed,
    edge: { ...s.edge, stopPoints: { ...s.edge.stopPoints } },
    instrument: { ...s.instrument },
    sizing: toSizing(s, id, o.riskPct ?? s.riskPct, o.match ?? s.matchStart),
    ruleset: { id: 'personal', config: { ruinPct: s.ruinPct } },
    stressTest: o.stress ?? s.stress,
  };
}

export function enabledMethods(s: SizingScenario): MethodId[] {
  return METHOD_IDS.filter((id) => s.enabled[id]);
}
