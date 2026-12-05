import { describe, expect, it } from 'vitest';
import { expectancyR, isNonPositiveEdge } from '../../../src/features/sizing/expectancy.ts';
import { defaultScenario } from '../../../src/features/sizing/scenario.ts';
import { NEGATIVE_EDGE } from '../../../src/features/sizing/copy.ts';

describe('expectancy after costs', () => {
  it('is positive for 50% / 1.5R with no costs', () => {
    const s = defaultScenario();
    expect(expectancyR(s)).toBeCloseTo(0.25, 12);
    expect(isNonPositiveEdge(s)).toBe(false);
  });

  it('is non-positive for 35% / 1.5R with costs', () => {
    const s = defaultScenario();
    s.edge.winRate = 0.35;
    s.instrument.commissionPerLot = 7;
    s.instrument.spreadSlippagePoints = 1;
    // gross 0.35 × 1.5 − 0.65 = −0.125; costs ($7 + 1 pip × $10) per lot over $300 risk per lot at 30 pips
    expect(expectancyR(s)).toBeCloseTo(-0.125 - 17 / 300, 12);
    expect(isNonPositiveEdge(s)).toBe(true);
  });

  it('counts costs: a thin edge turns non-positive once costs are added', () => {
    const s = defaultScenario();
    s.edge.winRate = 0.41; // gross 0.025R
    expect(isNonPositiveEdge(s)).toBe(false);
    s.instrument.spreadSlippagePoints = 1; // 10/300 = 0.033R
    expect(isNonPositiveEdge(s)).toBe(true);
  });

  it('treats exactly zero as non-positive and leaves breakeven trades out of the loss rate', () => {
    const s = defaultScenario();
    s.edge.winRate = 0.4; // 0.6 − 0.6 = 0
    expect(isNonPositiveEdge(s)).toBe(true);
    s.edge.breakevenRate = 0.1; // 0.6 − 0.5 = 0.1
    expect(expectancyR(s)).toBeCloseTo(0.1, 12);
  });

  it('uses the exact warning text', () => {
    expect(NEGATIVE_EDGE).toBe('This edge loses money on average after costs. Sizing changes how fast the account shrinks, not whether it does.');
  });
});
