import { describe, expect, it } from 'vitest';
import { rank, stressSummary } from '../../../src/features/sizing/rank.ts';
import { pctTrim } from '../../../src/features/sizing/copy.ts';
import { metrics } from './fixtures.ts';

const goal = { depth: 0.2, maxShare: 0.05 };

describe('ranking', () => {
  it('ranks methods meeting the limit by median, then lists a breaking method marked with its share', () => {
    const r = rank(
      [
        metrics('fixedLot', 'Fixed lot', 16_000, 0.09),
        metrics('fixedCash', 'Fixed cash risk', 13_000, 0.03),
        metrics('pctBalance', '% of balance', 14_210, 0.031),
        metrics('pctRoom', '% of remaining room', 12_000, 0.05),
        metrics('stepDown', '% of balance with step-down', 13_500, 0.01),
      ],
      goal,
      0.01,
    );
    expect(r.rows.map((x) => x.metrics.id)).toEqual(['pctBalance', 'stepDown', 'fixedCash', 'pctRoom', 'fixedLot']);
    expect(r.rows.map((x) => x.position)).toEqual([1, 2, 3, 4, null]);
    expect(r.rows[4].mark).toBe('Breaks drawdown limit (9% of paths)');
    expect(r.rows.slice(0, 4).every((x) => x.mark === null)).toBe(true);
    expect(r.leader?.id).toBe('pctBalance');
    expect(r.headline).toBe('% of balance leads: median $14,210, 3.1% of paths hit a 20% drawdown.');
  });

  it('says so when no method meets the limit, and still returns every result', () => {
    const r = rank([metrics('fixedLot', 'Fixed lot', 11_000, 0.12), metrics('pctBalance', '% of balance', 12_000, 0.08)], goal, 0.01);
    expect(r.noneMeets).toBe(true);
    expect(r.leader).toBeNull();
    expect(r.headline).toBe('No method meets your drawdown limit at 1% risk. Lower the risk or loosen the limit.');
    expect(r.rows.map((x) => x.mark)).toEqual(['Breaks drawdown limit (8% of paths)', 'Breaks drawdown limit (12% of paths)']);
  });

  it('formats risk and shares without trailing zeros', () => {
    expect(rank([metrics('fixedLot', 'Fixed lot', 1, 0.5)], goal, 0.0125).headline).toContain('at 1.25% risk');
    expect(pctTrim(0.094, 1)).toBe('9.4%');
    expect(pctTrim(0.05)).toBe('5%');
  });

  it('breaks ties on median by the lower drawdown share', () => {
    const r = rank([metrics('fixedLot', 'Fixed lot', 12_000, 0.04), metrics('fixedCash', 'Fixed cash risk', 12_000, 0.02)], goal, 0.01);
    expect(r.leader?.id).toBe('fixedCash');
  });
});

describe('stress summary', () => {
  const at = (winRate: number, leader: [string, string] | null) => ({
    label: String(winRate),
    winRate,
    ranking: rank(
      leader ? [metrics(leader[0] as 'fixedLot', leader[1], 12_000, 0.01)] : [metrics('fixedLot', 'Fixed lot', 9_000, 0.5)],
      goal,
      0.01,
    ),
  });

  it('says the ranking holds when the leader is the same at all three win rates', () => {
    const s = stressSummary([at(0.5, ['pctBalance', '% of balance']), at(0.45, ['pctBalance', '% of balance']), at(0.55, ['pctBalance', '% of balance'])]);
    expect(s.same).toBe(true);
    expect(s.message).toBe('% of balance leads at all three win rates, so the ranking holds if your win rate is 5 points off.');
  });

  it('names the leader at each win rate when it changes', () => {
    const s = stressSummary([at(0.5, ['pctBalance', '% of balance']), at(0.45, ['pctRoom', '% of remaining room']), at(0.55, ['fixedLot', 'Fixed lot'])]);
    expect(s.same).toBe(false);
    expect(s.leaders.map((l) => l.winRate)).toEqual([0.45, 0.5, 0.55]);
    expect(s.message).toBe(
      'The leader changes with the win rate: % of remaining room at 45%, % of balance at 50%, Fixed lot at 55%. The ranking depends on the edge being accurate.',
    );
  });

  it('handles a win rate where no method meets the limit', () => {
    const s = stressSummary([at(0.5, ['pctBalance', '% of balance']), at(0.45, null), at(0.55, ['pctBalance', '% of balance'])]);
    expect(s.message).toContain('no method at 45%');
    const none = stressSummary([at(0.5, null), at(0.45, null), at(0.55, null)]);
    expect(none.message).toBe('No method meets your drawdown limit at any of the three win rates.');
  });
});
