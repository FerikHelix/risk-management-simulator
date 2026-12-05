import type { SimConfig, SizingConfig } from '../../engine/index.ts';
import type { FundedConfig, LimitsConfig, PhaseConfig } from './rules/rulesets.ts';
import {
  PHASE_CAP_DAYS, amountOf, levels, type LimitRules, type PropScenario, type SizingBasis,
} from './scenario.ts';

/**
 * Converts a starting risk, as a share of account size, to the selected sizing basis (design D4), so the
 * first trade risks `risk × size` whichever basis is used.
 */
export function toSizing(risk: number, basis: SizingBasis, size: number, maxLossAmount: number, capToDailyRoom: boolean): SizingConfig {
  const base: SizingConfig['base'] =
    basis === 'room' ? { kind: 'pctRoom', pct: maxLossAmount > 0 ? (risk * size) / maxLossAmount : 0 }
    : basis === 'balance' ? { kind: 'pctBalance', pct: risk }
    : { kind: 'fixedCash', amount: risk * size };
  return { base, capToDailyRoom };
}

export function resolveLimits(r: LimitRules, s: PropScenario): LimitsConfig {
  const amount = amountOf(r.maxLoss, r.size);
  return {
    start: r.size,
    daily: r.daily.enabled ? { pct: r.daily.pct, basis: r.daily.basis, initial: r.size } : null,
    measure: r.measure,
    drawdown: { style: r.maxLoss.style, amount, start: r.size, lockLevel: r.maxLoss.style !== 'static' && r.maxLoss.lockAtStart ? r.size : null },
    minDays: r.minDays,
    consistency: r.consistency.enabled ? r.consistency.maxShare : null,
    tradeCap: s.tradeCap,
    dailyStop: s.dailyStop === null ? null : s.dailyStop * r.size,
    excursions: { ...s.excursions },
  };
}

const common = (s: PropScenario) => ({
  seed: s.seed,
  edge: { ...s.edge, stopPoints: { ...s.edge.stopPoints } },
  instrument: { ...s.instrument },
});

export function phaseConfig(s: PropScenario, k: number, risk: number, paths: number): SimConfig {
  const r = s.phases[k];
  const config: PhaseConfig = {
    ...resolveLimits(r, s),
    targetLevel: r.size + amountOf(r.target, r.size),
    timeLimit: r.timeLimit,
    holdRisk: s.holdRisk * r.size,
  };
  return {
    ...common(s),
    startBalance: r.size,
    days: r.timeLimit ?? PHASE_CAP_DAYS,
    paths,
    sizing: toSizing(risk, s.basis, r.size, amountOf(r.maxLoss, r.size), s.capToDailyRoom),
    ruleset: { id: 'propPhase', config },
  };
}

export function fundedConfig(s: PropScenario, risk: number, paths: number): SimConfig {
  const f = s.funded;
  const config: FundedConfig = {
    ...resolveLimits(f, s),
    split: f.split,
    payoutEvery: f.payoutEvery,
    minPayout: f.minPayout,
    buffer: f.buffer,
    lockAfterPayout: f.lockAfterPayout,
  };
  return {
    ...common(s),
    startBalance: f.size,
    days: f.horizon,
    paths,
    sizing: toSizing(risk, s.basis, f.size, amountOf(f.maxLoss, f.size), s.capToDailyRoom),
    ruleset: { id: 'propFunded', config },
  };
}

export interface RunPlan {
  evalLevels: number[];
  fundedLevels: number[];
  phases: number;
  configs: SimConfig[];
  /** configs index of phase k at evaluation level i. */
  phaseIdx: (i: number, k: number) => number;
  /** configs index of funded level j. */
  fundedIdx: (j: number) => number;
}

function plan(s: PropScenario, evalLevels: number[], fundedLevels: number[], paths: number): RunPlan {
  const phases = s.phases.length;
  const configs: SimConfig[] = [];
  for (const e of evalLevels) for (let k = 0; k < phases; k++) configs.push(phaseConfig(s, k, e, paths));
  for (const f of fundedLevels) configs.push(fundedConfig(s, f, paths));
  const nEval = evalLevels.length * phases;
  return {
    evalLevels, fundedLevels, phases, configs,
    phaseIdx: (i, k) => i * phases + k,
    fundedIdx: (j) => nEval + j,
  };
}

/** The optimizer: one config per (evaluation level, phase) and per funded level, in a single batch (design D1). */
export function planGrid(s: PropScenario): RunPlan {
  return plan(s, levels(s.grid.eval), levels(s.grid.funded), s.paths);
}

/** A single risk pair at full path count. */
export function planPair(s: PropScenario, evalRisk: number, fundedRisk: number, paths: number): RunPlan {
  return plan(s, [evalRisk], [fundedRisk], paths);
}
