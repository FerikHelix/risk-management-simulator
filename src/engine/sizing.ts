import type { AccountState, Gate, InstrumentConfig, SizingConfig } from './types.ts';

const EPS = 1e-6;

/** Target risk in currency for the next trade, before lot rounding. */
export function targetRisk(
  sizing: SizingConfig,
  acct: AccountState,
  gate: Gate,
  stopPoints: number,
  inst: InstrumentConfig,
): number {
  let risk: number;
  if (gate.riskOverride !== undefined) {
    risk = gate.riskOverride;
  } else {
    const base = sizing.base;
    switch (base.kind) {
      case 'fixedLot':
        risk = base.lots * stopPoints * inst.valuePerPointPerLot;
        break;
      case 'fixedCash':
        risk = base.amount;
        break;
      case 'pctBalance':
        risk = base.pct * acct.balance;
        break;
      case 'pctRoom':
        risk = base.pct * Math.max(0, acct.balance - gate.breachLevel);
        break;
    }
    const dd = sizing.ddScaling;
    if (dd && acct.peak > 0 && (acct.peak - acct.balance) / acct.peak >= dd.thresholdPct - EPS) {
      risk *= dd.factor;
    }
    if (sizing.minRisk !== undefined) risk = Math.max(risk, sizing.minRisk);
    if (sizing.maxRisk !== undefined) risk = Math.min(risk, sizing.maxRisk);
  }
  if (sizing.capToDailyRoom && gate.dailyRoom !== null) {
    const tradesLeft = Math.max(1, acct.tradesPerDay - acct.tradesToday);
    risk = Math.min(risk, Math.max(0, gate.dailyRoom) / tradesLeft);
  }
  return risk;
}

export interface Sized {
  lots: number;
  realized: number;
  skipped: boolean;
}

/** Converts a target risk to a lot size: round down to the lot step, then apply the minimum-lot policy. */
export function sizeTrade(target: number, stopPoints: number, inst: InstrumentConfig, out: Sized): Sized {
  const perLot = stopPoints * inst.valuePerPointPerLot;
  if (!(target > 0) || !(perLot > 0)) {
    out.lots = 0; out.realized = 0; out.skipped = true;
    return out;
  }
  const steps = Math.floor(target / perLot / inst.lotStep + EPS);
  let lots = roundToStep(steps * inst.lotStep, inst.lotStep);
  if (lots < inst.minLot - EPS) {
    if (inst.minLotPolicy === 'skip') {
      out.lots = 0; out.realized = 0; out.skipped = true;
      return out;
    }
    lots = inst.minLot;
  }
  out.lots = lots;
  out.realized = lots * perLot;
  out.skipped = false;
  return out;
}

function roundToStep(x: number, step: number): number {
  const decimals = Math.max(0, Math.ceil(-Math.log10(step) - EPS));
  return Number(x.toFixed(decimals));
}

/** Commission plus spread and slippage, scaling with lot size. */
export function tradeCost(lots: number, inst: InstrumentConfig): number {
  return lots * (inst.commissionPerLot + inst.spreadSlippagePoints * inst.valuePerPointPerLot);
}
