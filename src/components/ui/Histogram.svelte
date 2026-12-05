<script lang="ts">
  import { onMount } from 'svelte';
  import uPlot from 'uplot';
  import 'uplot/dist/uPlot.min.css';
  import { pct } from '../../lib/format.ts';
  import { onThemeChange, readChartTheme, tooltipRow, withAlpha } from './chart-theme.ts';
  import DataTable from './DataTable.svelte';

  export interface HistSeries {
    id: string;
    label: string;
    /** Categorical slot, 1-5. */
    slot: number;
    values: ArrayLike<number>;
  }
  interface Props {
    series: HistSeries[];
    title: string;
    xLabel: string;
    /** Formats a bin edge, e.g. pct or money. */
    format: (v: number) => string;
    bins?: number;
    /** Fixed domain; defaults to the data range. */
    domain?: [number, number];
    height?: number;
  }
  let { series, title, xLabel, format, bins = 30, domain, height = 240 }: Props = $props();

  let wrap: HTMLDivElement;
  let tip: HTMLDivElement;
  let plot: uPlot | null = null;
  let themeTick = $state(0);

  /** Shared bins so series compare directly; counts are shares of each series' paths. */
  const hist = $derived.by(() => {
    let lo = domain?.[0] ?? Infinity;
    let hi = domain?.[1] ?? -Infinity;
    if (!domain) {
      for (const s of series) {
        for (let i = 0; i < s.values.length; i++) {
          if (s.values[i] < lo) lo = s.values[i];
          if (s.values[i] > hi) hi = s.values[i];
        }
      }
    }
    if (!Number.isFinite(lo)) return { edges: [0, 1], shares: series.map(() => [0]) };
    if (hi === lo) hi = lo + 1;
    const w = (hi - lo) / bins;
    const edges = Array.from({ length: bins + 1 }, (_, i) => lo + i * w);
    const shares = series.map((s) => {
      const c = new Array(bins).fill(0);
      for (let i = 0; i < s.values.length; i++) {
        const k = Math.min(bins - 1, Math.max(0, Math.floor((s.values[i] - lo) / w)));
        c[k]++;
      }
      return c.map((x) => (s.values.length ? x / s.values.length : 0));
    });
    return { edges, shares };
  });

  function build() {
    plot?.destroy();
    plot = null;
    if (!wrap || series.length === 0) return;
    const t = readChartTheme();
    const { edges, shares } = hist;
    const single = series.length === 1;
    const nb = edges.length - 1;
    // bars sit on bin centres; outlines step across bin edges (last value repeated to close the step)
    const x = single ? edges.slice(0, nb).map((e, i) => (e + edges[i + 1]) / 2) : edges;
    const ys = shares.map((s) => (single ? s : [...s, s[nb - 1]]));
    const maxShare = Math.max(0.0001, ...shares.flat());
    const axis = (label: string): uPlot.Axis => ({
      stroke: t.text2, font: t.font, labelFont: t.font, label,
      grid: { stroke: t.grid, width: 1 }, ticks: { stroke: t.axis, width: 1, size: 4 },
    });
    const barPaths = uPlot.paths.bars!({ size: [0.86, 24], radius: 0.15 });
    const stepPaths = uPlot.paths.stepped!({ align: 1 });
    plot = new uPlot(
      {
        width: wrap.clientWidth,
        height,
        legend: { show: false },
        cursor: { y: false, points: { show: false }, drag: { x: false, y: false } },
        scales: { x: { time: false, range: () => [edges[0], edges[nb]] }, y: { range: () => [0, maxShare * 1.1] } },
        axes: [
          { ...axis(xLabel), values: (_u, vals) => vals.map(format) },
          { ...axis('Share of paths'), size: 56, values: (_u, vals) => vals.map((v) => pct(v, 0)) },
        ],
        series: [
          {},
          ...series.map((s) => {
            const c = t.series[s.slot - 1];
            return single
              ? { stroke: c, fill: withAlpha(c, 0.85), width: 0, paths: barPaths, points: { show: false } }
              : { stroke: c, width: 2, paths: stepPaths, points: { show: false } };
          }),
        ],
        hooks: {
          setCursor: [
            (u) => {
              const left = u.cursor.left;
              if (left == null || left < 0) {
                tip.hidden = true;
                return;
              }
              const v = u.posToVal(left, 'x');
              const k = Math.min(nb - 1, Math.max(0, Math.floor(((v - edges[0]) / (edges[nb] - edges[0])) * nb)));
              tip.replaceChildren();
              const head = document.createElement('div');
              head.className = 'tt-head';
              head.textContent = `${format(edges[k])} to ${format(edges[k + 1])}`;
              tip.append(head);
              series.forEach((s, i) => tip.append(tooltipRow(t.series[s.slot - 1], pct(shares[i][k]), s.label)));
              tip.hidden = false;
              const px = left + u.over.offsetLeft;
              const flip = px > wrap.clientWidth - 200;
              tip.style.left = `${flip ? px - 12 : px + 12}px`;
              tip.style.transform = flip ? 'translateX(-100%)' : '';
            },
          ],
        },
      },
      [x, ...ys] as uPlot.AlignedData,
      wrap,
    );
  }

  onMount(() => {
    const ro = new ResizeObserver(() => plot?.setSize({ width: wrap.clientWidth, height }));
    ro.observe(wrap);
    const off = onThemeChange(() => themeTick++);
    return () => {
      ro.disconnect();
      off();
      plot?.destroy();
    };
  });

  $effect(() => {
    void [hist, height, themeTick];
    build();
  });

  const tableRows = $derived(
    hist.shares[0]?.map((_, k) => {
      const row: Record<string, string> = { range: `${format(hist.edges[k])} to ${format(hist.edges[k + 1])}` };
      series.forEach((s, i) => (row[s.id] = pct(hist.shares[i][k])));
      return row;
    }) ?? [],
  );
  const tableCols = $derived([{ key: 'range', label: xLabel }, ...series.map((s) => ({ key: s.id, label: s.label }))]);
</script>

<figure class="chart">
  <figcaption>
    <span class="title">{title}</span>
    {#if series.length >= 2}
      <ul class="legend">
        {#each series as s (s.id)}
          <li><span class="key" style:background={`var(--series-${s.slot})`}></span>{s.label}</li>
        {/each}
      </ul>
    {/if}
  </figcaption>
  <div class="plot" bind:this={wrap} aria-hidden="true">
    <div class="tooltip" bind:this={tip} hidden></div>
  </div>
  <details>
    <summary>Show as table</summary>
    <DataTable caption={title} hideCaption columns={tableCols} rows={tableRows} />
  </details>
</figure>

<style>
  .chart { margin: 0; display: grid; gap: var(--sp-2); }
  figcaption { display: grid; gap: var(--sp-1); }
  .title { font-weight: 600; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: var(--sp-3); margin: 0; padding: 0; font-size: var(--fs-0); color: var(--text-2); }
  .legend li { display: inline-flex; align-items: center; gap: 6px; }
  .key { width: 14px; height: 2px; display: inline-block; }
  .plot { position: relative; width: 100%; }
  .tooltip { position: absolute; top: 8px; z-index: 2; pointer-events: none; background: var(--surface); border: 1px solid var(--hairline); border-radius: var(--radius); padding: var(--sp-2) var(--sp-3); font-size: var(--fs-0); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12); }
  .tooltip :global(.tt-head) { color: var(--text-2); margin-bottom: 2px; }
  .tooltip :global(.tt-row) { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .tooltip :global(.tt-key) { width: 12px; height: 2px; display: inline-block; }
  .tooltip :global(strong) { color: var(--text); font-variant-numeric: tabular-nums; }
  .tooltip :global(.tt-name) { color: var(--text-2); }
  details summary { font-size: var(--fs-0); color: var(--accent); cursor: pointer; width: fit-content; }
  details[open] summary { margin-bottom: var(--sp-2); }
</style>
