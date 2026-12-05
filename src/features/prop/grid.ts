import type { SimResult } from '../../engine/index.ts';
import type { RunPlan } from './configs.ts';
import {
  attemptShares, cellNumbers, convolve, fundedStats, phaseStats, pmfQuantile, seededRandom,
  type CellNumbers, type FundedStats, type Money, type PhaseStats,
} from './combine.ts';
import { fundedOutcomes, phaseOutcomes, type Cause, type FundedOutcomes, type PhaseOutcomes } from './outcomes.ts';

export const BOOTSTRAP_RESAMPLES = 200;

export interface RowStats {
  risk: number;
  phases: PhaseOutcomes[];
  phaseStats: PhaseStats[];
  /** How one attempt ends, summing to 1. */
  attempt: Record<Cause, number>;
  /** Half-width of the 95% interval on the pass chance per attempt. */
  passCi: number;
  daysMedian: number | null;
  daysP90: number | null;
  /** Days-to-pass distribution (all phases), given a pass. */
  daysPmf: Float64Array;
}

export interface ColStats extends FundedStats {
  risk: number;
  outcomes: FundedOutcomes;
}

export interface Cell extends CellNumbers {
  i: number;
  j: number;
  evalRisk: number;
  fundedRisk: number;
  best: boolean;
  /** Statistically tied with the best cell (and not the best itself). */
  tied: boolean;
}

export interface GridResult {
  rows: RowStats[];
  cols: ColStats[];
  cells: Cell[][];
  /** Highest expected net result; null when no cell is above $0. */
  best: Cell | null;
  /** Cell with the highest expected net result, even when it is negative. */
  top: Cell;
  paths: number;
  money: Money;
}

function rowStats(risk: number, phases: PhaseOutcomes[], idx?: ArrayLike<number>): RowStats {
  const stats = phases.map((o) => phaseStats(o, idx));
  const attempt = attemptShares(stats);
  const n = idx ? idx.length : phases[0].n;
  const daysPmf = convolve(stats.map((s) => s.passDays));
  return {
    risk, phases, phaseStats: stats, attempt,
    passCi: 1.96 * Math.sqrt((attempt.pass * (1 - attempt.pass)) / Math.max(1, n)),
    daysMedian: pmfQuantile(daysPmf, 0.5),
    daysP90: pmfQuantile(daysPmf, 0.9),
    daysPmf,
  };
}

/** Builds the grid from one runBatch over planGrid() configs, and marks ties by paired bootstrap (design D5). */
export function buildGrid(plan: RunPlan, results: SimResult[], money: Money, seed: number, resamples = BOOTSTRAP_RESAMPLES): GridResult {
  const rows = plan.evalLevels.map((risk, i) =>
    rowStats(risk, Array.from({ length: plan.phases }, (_, k) => phaseOutcomes(results[plan.phaseIdx(i, k)]))),
  );
  const cols: ColStats[] = plan.fundedLevels.map((risk, j) => {
    const outcomes = fundedOutcomes(results[plan.fundedIdx(j)]);
    return { risk, outcomes, ...fundedStats(outcomes) };
  });
  const cells = rows.map((r, i) =>
    cols.map((c, j) => ({
      i, j, evalRisk: r.risk, fundedRisk: c.risk, best: false, tied: false,
      ...cellNumbers(r.attempt.pass, c.payoutIfFunded, c.q1, money),
    })),
  );
  let top = cells[0][0];
  for (const row of cells) for (const c of row) if (c.net > top.net) top = c;
  const best = top.net > 0 ? top : null;
  if (best) best.best = true;
  if (best && resamples > 0) {
    markTies(rows, cols, cells, best, money, seed, resamples);
  }
  return { rows, cols, cells, best, top, paths: rows[0]?.phases[0].n ?? 0, money };
}

/**
 * Paired bootstrap: per-path indices are drawn once per resample and reused for every row and column,
 * which is valid because all configs share seeds. A cell is tied when the 95% interval of best − cell
 * includes 0.
 */
function markTies(rows: RowStats[], cols: ColStats[], cells: Cell[][], best: Cell, money: Money, seed: number, resamples: number): void {
  const n = rows[0].phases[0].n;
  const rnd = seededRandom(seed ^ 0xb007);
  const idx = new Uint32Array(n);
  const diffs = cells.map((row) => row.map(() => new Float64Array(resamples)));
  for (let b = 0; b < resamples; b++) {
    for (let t = 0; t < n; t++) idx[t] = Math.min(n - 1, Math.floor(rnd() * n));
    const P = rows.map((r) => r.phases.reduce((acc, o) => acc * passShare(o, idx), 1));
    const F = cols.map((c) => fundedStats(c.outcomes, idx));
    const net = (i: number, j: number) => cellNumbers(P[i], F[j].payoutIfFunded, F[j].q1, money).net;
    const bestNet = net(best.i, best.j);
    for (const row of cells) for (const c of row) diffs[c.i][c.j][b] = bestNet - net(c.i, c.j);
  }
  for (const row of cells) {
    for (const c of row) {
      if (c.best) continue;
      const d = diffs[c.i][c.j].sort();
      c.tied = d[Math.floor(0.025 * (resamples - 1))] <= 0;
    }
  }
}

function passShare(o: PhaseOutcomes, idx: ArrayLike<number>): number {
  let k = 0;
  for (let t = 0; t < idx.length; t++) if (o.cause[idx[t]] === 0) k++;
  return k / idx.length;
}

export { rowStats };
