import { midStop } from './methods.ts';
import type { SizingScenario } from './scenario.ts';

/**
 * Expected result per trade in R, after costs (design D4). Costs scale with lot size, as does the
 * risk at a given stop, so cost in R is the same for any lot size: cost per lot / risk per lot at the
 * midpoint stop.
 */
export function expectancyR(s: SizingScenario): number {
  const { winRate, breakevenRate, avgWinR, lossR } = s.edge;
  const lossRate = Math.max(0, 1 - winRate - breakevenRate);
  const gross = winRate * avgWinR - lossRate * lossR;
  const { commissionPerLot, spreadSlippagePoints, valuePerPointPerLot } = s.instrument;
  const riskPerLot = midStop(s) * valuePerPointPerLot;
  const costR = riskPerLot > 0 ? (commissionPerLot + spreadSlippagePoints * valuePerPointPerLot) / riskPerLot : 0;
  return gross - costR;
}

/** True when the edge makes nothing or loses on average after costs. */
export function isNonPositiveEdge(s: SizingScenario): boolean {
  return expectancyR(s) <= 1e-12;
}
