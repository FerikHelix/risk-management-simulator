import type { Bands } from './types.ts';

/** Linear-interpolated percentile (type 7) of an ascending-sorted array. q in [0, 1]. */
export function percentileSorted(sorted: ArrayLike<number>, q: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const pos = (n - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function percentile(values: ArrayLike<number>, q: number): number {
  const sorted = Float64Array.from(values as ArrayLike<number>).sort();
  return percentileSorted(sorted, q);
}

/** Percentile bands from a path-major matrix (nPaths rows of nPoints). */
/** `onColumn` is called with the number of columns done, so long band jobs can report progress. */
export function computeBands(matrix: Float32Array, nPaths: number, nPoints: number, onColumn?: (done: number) => void): Bands {
  const bands: Bands = {
    p5: new Float32Array(nPoints),
    p25: new Float32Array(nPoints),
    p50: new Float32Array(nPoints),
    p75: new Float32Array(nPoints),
    p95: new Float32Array(nPoints),
  };
  const col = new Float32Array(nPaths);
  for (let j = 0; j < nPoints; j++) {
    for (let i = 0; i < nPaths; i++) col[i] = matrix[i * nPoints + j];
    col.sort();
    bands.p5[j] = percentileSorted(col, 0.05);
    bands.p25[j] = percentileSorted(col, 0.25);
    bands.p50[j] = percentileSorted(col, 0.5);
    bands.p75[j] = percentileSorted(col, 0.75);
    bands.p95[j] = percentileSorted(col, 0.95);
    onColumn?.(j + 1);
  }
  return bands;
}
