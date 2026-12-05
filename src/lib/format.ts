const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** $12,345 (or $12.35 when cents matter for small amounts). */
export function money(v: number, cents = false): string {
  if (!Number.isFinite(v)) return '–';
  return (cents ? money2 : money0).format(v);
}

/** Axis ticks: in full under 10,000, then k / M with no trailing zeros. */
export function moneyTick(v: number): string {
  const a = Math.abs(v);
  if (a < 10_000) return money0.format(v);
  if (a < 1_000_000) return `${v < 0 ? '-' : ''}$${trim(a / 1000)}k`;
  return `${v < 0 ? '-' : ''}$${trim(a / 1_000_000)}M`;
}

/** Fraction to percent: pct(0.0123) = "1.2%". */
export function pct(v: number, digits = 1): string {
  if (!Number.isFinite(v)) return '–';
  return `${(v * 100).toFixed(digits)}%`;
}

export function count(v: number): string {
  return int.format(v);
}

function trim(x: number): string {
  return Number(x.toFixed(x < 10 ? 1 : 0)).toString();
}
