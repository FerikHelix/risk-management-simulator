import { DEFAULT_EDGE, DEFAULT_INSTRUMENT } from '../../engine/index.ts';
import { DEFAULT_EXCURSIONS } from './rules/excursion.ts';
import {
  GRID_PATHS, amountOf, type FundedRules, type LimitRules, type PhaseRules, type PropScenario,
} from './scenario.ts';

/**
 * Three starting points (design D6). The names describe the shape of the rules, not any firm, and every
 * value is editable after picking one.
 */
export const TEMPLATES = [
  { id: 'two-step', label: '2-step classic' },
  { id: 'one-step', label: '1-step trailing' },
  { id: 'futures-eod', label: 'Futures EOD trailing' },
] as const;
export type TemplateId = (typeof TEMPLATES)[number]['id'];

const limitsFor = (over: Partial<LimitRules> & Pick<LimitRules, 'size' | 'maxLoss'>): LimitRules => ({
  daily: { enabled: true, pct: 0.05, basis: 'initial' },
  measure: 'equity',
  minDays: 0,
  consistency: { enabled: false, maxShare: 0.4 },
  ...over,
});

type TemplateRules = Pick<PropScenario, 'phases' | 'funded' | 'fee' | 'refund' | 'attempts' | 'instrument'> & {
  stopPoints: { min: number; max: number };
};

function templateRules(id: TemplateId): TemplateRules {
  const fundedDefaults = { split: 0.8, payoutEvery: 10, minPayout: 100, buffer: 0, lockAfterPayout: false, horizon: 120 };
  switch (id) {
    case 'two-step': {
      const base = limitsFor({ size: 100_000, maxLoss: { kind: 'pct', value: 0.1, style: 'static', lockAtStart: false } });
      const phase = (target: number): PhaseRules => ({ ...structuredClone(base), minDays: 4, target: { kind: 'pct', value: target }, timeLimit: null });
      return {
        phases: [phase(0.08), phase(0.05)],
        funded: { ...structuredClone(base), ...fundedDefaults },
        fee: 500, refund: true, attempts: 3,
        instrument: { ...DEFAULT_INSTRUMENT },
        stopPoints: { min: 15, max: 45 },
      };
    }
    case 'one-step': {
      const base = limitsFor({
        size: 100_000,
        daily: { enabled: true, pct: 0.03, basis: 'initial' },
        maxLoss: { kind: 'pct', value: 0.06, style: 'eod', lockAtStart: true },
      });
      return {
        phases: [{ ...structuredClone(base), minDays: 3, target: { kind: 'pct', value: 0.1 }, timeLimit: null }],
        funded: { ...structuredClone(base), ...fundedDefaults, buffer: 6_000 },
        fee: 500, refund: false, attempts: 3,
        instrument: { ...DEFAULT_INSTRUMENT },
        stopPoints: { min: 15, max: 45 },
      };
    }
    case 'futures-eod': {
      const base = limitsFor({
        size: 50_000,
        daily: { enabled: false, pct: 0.02, basis: 'initial' },
        maxLoss: { kind: 'amount', value: 2_000, style: 'eod', lockAtStart: true },
        consistency: { enabled: true, maxShare: 0.4 },
      });
      return {
        phases: [{ ...structuredClone(base), minDays: 2, target: { kind: 'amount', value: 3_000 }, timeLimit: null }],
        funded: { ...structuredClone(base), ...fundedDefaults, split: 0.9, buffer: 2_000, minPayout: 500 },
        fee: 150, refund: false, attempts: 3,
        instrument: { ...DEFAULT_INSTRUMENT, kind: 'futures', valuePerPointPerLot: 50, lotStep: 1, minLot: 1, commissionPerLot: 4 },
        stopPoints: { min: 4, max: 12 },
      };
    }
  }
}

/** Replaces the rules, fees and instrument with a template's, keeping the edge, sizing and grid settings. */
export function applyTemplate(s: PropScenario, id: TemplateId): PropScenario {
  const t = templateRules(id);
  return {
    ...s,
    template: id,
    phases: t.phases,
    funded: t.funded,
    fee: t.fee,
    refund: t.refund,
    attempts: t.attempts,
    instrument: t.instrument,
    edge: { ...s.edge, stopPoints: t.stopPoints },
  };
}

export function defaultScenario(): PropScenario {
  const blank: PropScenario = {
    template: 'two-step',
    phases: [],
    funded: undefined as unknown as FundedRules,
    fee: 0,
    refund: false,
    attempts: 3,
    basis: 'room',
    capToDailyRoom: true,
    dailyStop: null,
    tradeCap: 5,
    holdRisk: 0.001,
    excursions: { ...DEFAULT_EXCURSIONS },
    edge: { ...DEFAULT_EDGE, stopPoints: { min: 15, max: 45 } },
    instrument: { ...DEFAULT_INSTRUMENT },
    grid: { eval: { from: 0.0025, to: 0.02, step: 0.0025 }, funded: { from: 0.0025, to: 0.02, step: 0.0025 } },
    manual: { evalRisk: 0.01, fundedRisk: 0.005 },
    paths: GRID_PATHS,
    seed: 7,
  };
  return applyTemplate(blank, 'two-step');
}

/** Settings that make the funded stage behave badly, each as one sentence for the user. */
export function fundedWarnings(s: PropScenario): string[] {
  const f = s.funded;
  const out: string[] = [];
  if (f.maxLoss.style === 'static') return out;
  if (f.maxLoss.lockAtStart && f.buffer <= 0) {
    out.push(
      'The funded breach level locks at the starting balance and there is no withdrawal buffer, so every payout puts the balance on the breach level.',
    );
  } else if (!f.maxLoss.lockAtStart && f.buffer < amountOf(f.maxLoss, f.size)) {
    out.push(
      'A payout lowers the balance but not a trailing breach level, so withdrawing down to the buffer can leave the account at or below it. Lock the level at the start, or keep a buffer at least as large as the maximum loss.',
    );
  }
  return out;
}

/** The template whose rules, fees and instrument the scenario still matches exactly, or 'custom'. */
export function matchTemplate(s: PropScenario): string {
  const key = (x: PropScenario) => JSON.stringify([x.phases, x.funded, x.fee, x.refund, x.attempts, x.instrument, x.edge.stopPoints]);
  const mine = key(s);
  for (const t of TEMPLATES) if (key(applyTemplate(s, t.id)) === mine) return t.id;
  return 'custom';
}
