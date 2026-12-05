/** Percentile of an ascending array, linear interpolation (type 7). */
export function percentileOf(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** Expands a day pmf into `n` evenly spaced quantile values, for drawing it as a histogram. */
export function pmfSamples(pmf: Float64Array, n = 1000): Float64Array {
  let total = 0;
  for (const x of pmf) total += x;
  const out = new Float64Array(total > 0 ? n : 0);
  if (total <= 0) return out;
  let d = 0;
  let cum = pmf[0] / total;
  for (let k = 0; k < n; k++) {
    const q = (k + 0.5) / n;
    while (cum < q && d < pmf.length - 1) cum += pmf[++d] / total;
    out[k] = d;
  }
  return out;
}
