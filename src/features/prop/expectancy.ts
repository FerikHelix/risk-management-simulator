import type { PropScenario } from './scenario.ts';

/**
 * Expected result per trade in R after costs. Costs scale with lot size like the risk does, so cost in R is
 * cost per lot over risk per lot at the midpoint stop.
 */
export function expectancyR(s: PropScenario): number {
  const { winRate, breakevenRate, avgWinR, lossR, stopPoints } = s.edge;
  const gross = winRate * avgWinR - Math.max(0, 1 - winRate - breakevenRate) * lossR;
  const { commissionPerLot, spreadSlippagePoints, valuePerPointPerLot } = s.instrument;
  const riskPerLot = ((stopPoints.min + stopPoints.max) / 2) * valuePerPointPerLot;
  const costR = riskPerLot > 0 ? (commissionPerLot + spreadSlippagePoints * valuePerPointPerLot) / riskPerLot : 0;
  return gross - costR;
}

export function isNonPositiveEdge(s: PropScenario): boolean {
  return expectancyR(s) <= 1e-12;
}
