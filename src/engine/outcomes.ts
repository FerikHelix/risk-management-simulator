import type { EdgeConfig } from './types.ts';
import type { Rng } from './rng.ts';

export const WIN = 0;
export const BE = 1;
export const LOSS = 2;

export interface Outcome {
  kind: number;
  stop: number;
}

/**
 * Draws one trade slot. Always consumes exactly two numbers from the outcome stream,
 * whether or not the trade is later taken, so every configuration sees the same slots.
 */
export function drawOutcome(rng: Rng, edge: EdgeConfig, winRate: number, out: Outcome): Outcome {
  const u = rng();
  const v = rng();
  out.kind = u < winRate ? WIN : u < winRate + edge.breakevenRate ? BE : LOSS;
  out.stop = edge.stopPoints.min + v * (edge.stopPoints.max - edge.stopPoints.min);
  return out;
}

/** Keeps a stress-tested win rate inside [0, 1 - breakevenRate]. */
export function clampWinRate(winRate: number, breakevenRate: number): number {
  return Math.min(Math.max(winRate, 0), Math.max(0, 1 - breakevenRate));
}
