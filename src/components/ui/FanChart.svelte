<script lang="ts">
  import { onMount } from 'svelte';
  import uPlot from 'uplot';
  import 'uplot/dist/uPlot.min.css';
  import type { Bands } from '../../engine/types.ts';
  import { money, moneyTick } from '../../lib/format.ts';
  import { onThemeChange, readChartTheme, tooltipRow, withAlpha } from './chart-theme.ts';
  import DataTable from './DataTable.svelte';

  export interface FanSeries {
    id: string;
    label: string;
    /** Categorical slot, 1-5, fixed per entity so colours never change with filtering. */
    slot: number;
    bands: Bands;
  }
  export interface RefLine {
    value: number;
    label: string;
  }
  interface Props {
    series: FanSeries[];
    /** Series whose 5-95 and 25-75 bands are drawn. Defaults to the first. */
    selectedId?: string | null;
    refLines?: RefLine[];
    title: string;
    xLabel?: string;
    height?: number;
    onselect?: (id: string) => void;
  }
  let { series, selectedId = null, refLines = [], title, xLabel = 'Trading day', height = 320, onselect }: Props = $props();

  let wrap: HTMLDivElement;
  let tip: HTMLDivElement;
  let plot: uPlot | null = null;
  let themeTick = $state(0);

  const selected = $derived(series.find((s) => s.id === selectedId) ?? series[0]);

  function build() {
    plot?.destroy();
    plot = null;
    if (!wrap || series.length === 0) return;
    const t = readChartTheme();
    const n = series[0].bands.p50.length;
    const x = Float64Array.from({ length: n }, (_, i) => i);
    const sel = selected;
    const selColor = t.series[sel.slot - 1];
    const data: ArrayLike<number>[] = [x, sel.bands.p95, sel.bands.p75, sel.bands.p25, sel.bands.p5];
    const hidden = { stroke: 'transparent', width: 0, points: { show: false } };
    const uSeries: uPlot.Series[] = [{}, { ...hidden }, { ...hidden }, { ...hidden }, { ...hidden }];
    for (const s of series) {
      data.push(s.bands.p50);
      uSeries.push({ stroke: t.series[s.slot - 1], width: 2, points: { show: false } });
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const arr of [sel.bands.p5, sel.bands.p95, ...series.map((s) => s.bands.p50)]) {
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] < lo) lo = arr[i];
        if (arr[i] > hi) hi = arr[i];
      }
    }
    for (const r of refLines) {
      lo = Math.min(lo, r.value);
      hi = Math.max(hi, r.value);
    }
    const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.05 || 1;

    const axis = (label: string): uPlot.Axis => ({
      stroke: t.text2,
      font: t.font,
      labelFont: t.font,
      label,
      grid: { stroke: t.grid, width: 1 },
      ticks: { stroke: t.axis, width: 1, size: 4 },
    });

    plot = new uPlot(
      {
        width: wrap.clientWidth,
        height,
        legend: { show: false },
        cursor: { y: false, points: { show: false }, drag: { x: false, y: false } },
        scales: { x: { time: false }, y: { range: () => [lo - pad, hi + pad] } },
        axes: [axis(xLabel), { ...axis(''), size: 64, values: (_u, vals) => vals.map(moneyTick) }],
        series: uSeries,
        bands: [
          { series: [1, 4], fill: withAlpha(selColor, t.dark ? 0.16 : 0.1) },
          { series: [2, 3], fill: withAlpha(selColor, t.dark ? 0.3 : 0.2) },
        ],
        hooks: {
          draw: [
            (u) => {
              const ctx = u.ctx;
              ctx.save();
              ctx.font = t.font;
              ctx.textAlign = 'left'; // uPlot leaves 'right' set after drawing y-axis labels
              ctx.textBaseline = 'alphabetic';
              for (const r of refLines) {
                const y = Math.round(u.valToPos(r.value, 'y', true)) + 0.5;
                ctx.strokeStyle = t.text2;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(u.bbox.left, y);
                ctx.lineTo(u.bbox.left + u.bbox.width, y);
                ctx.stroke();
                ctx.fillStyle = t.text2;
                ctx.fillText(`${r.label} ${money(r.value)}`, u.bbox.left + 6, y - 5);
              }
              ctx.restore();
            },
          ],
          setCursor: [
            (u) => {
              const idx = u.cursor.idx;
              if (idx == null || u.cursor.left == null || u.cursor.left < 0) {
                tip.hidden = true;
                return;
              }
              tip.replaceChildren();
              const head = document.createElement('div');
              head.className = 'tt-head';
              head.textContent = `Day ${idx}`;
              tip.append(head);
              for (const s of series) {
                tip.append(tooltipRow(t.series[s.slot - 1], money(s.bands.p50[idx]), `${s.label}, median`));
              }
              tip.append(
                tooltipRow(null, `${money(sel.bands.p25[idx])} to ${money(sel.bands.p75[idx])}`, 'middle 50%'),
                tooltipRow(null, `${money(sel.bands.p5[idx])} to ${money(sel.bands.p95[idx])}`, 'middle 90%'),
              );
              tip.hidden = false;
              const left = u.cursor.left + u.over.offsetLeft;
              const flip = left > wrap.clientWidth - 220;
              tip.style.left = `${flip ? left - 12 : left + 12}px`;
              tip.style.transform = flip ? 'translateX(-100%)' : '';
            },
          ],
        },
      },
      data as uPlot.AlignedData,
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
    void [series, selected, refLines, height, themeTick];
    build();
  });

  const tableRows = $derived.by(() => {
    if (series.length === 0) return [];
    const n = series[0].bands.p50.length;
    const step = Math.max(1, Math.round((n - 1) / 10));
    const days: number[] = [];
    for (let d = 0; d < n; d += step) days.push(d);
    if (days.at(-1) !== n - 1) days.push(n - 1);
    return days.map((d) => {
      const row: Record<string, string | number> = { day: d };
      const b = selected.bands;
      row.p5 = money(b.p5[d]);
      row.p25 = money(b.p25[d]);
      row.p50 = money(b.p50[d]);
      row.p75 = money(b.p75[d]);
      row.p95 = money(b.p95[d]);
      for (const s of series) if (s.id !== selected.id) row[`m_${s.id}`] = money(s.bands.p50[d]);
      return row;
    });
  });
  const tableCols = $derived([
    { key: 'day', label: 'Day' },
    { key: 'p5', label: `${selected?.label ?? ''} 5th` },
    { key: 'p25', label: '25th' },
    { key: 'p50', label: 'Median' },
    { key: 'p75', label: '75th' },
    { key: 'p95', label: '95th' },
    ...series.filter((s) => s.id !== selected?.id).map((s) => ({ key: `m_${s.id}`, label: `${s.label} median` })),
  ]);
</script>

<figure class="chart">
  <figcaption>
    <span class="title">{title}</span>
    {#if series.length >= 2}
      <ul class="legend" aria-label="Series. Choose one to show its percentile bands.">
        {#each series as s (s.id)}
          <li>
            <button type="button" aria-pressed={s.id === selected?.id} onclick={() => onselect?.(s.id)}>
              <span class="key" style:background={`var(--series-${s.slot})`}></span>{s.label}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <span class="note">Line: median. Shading: middle 50% and middle 90% of paths{series.length >= 2 ? ` for ${selected?.label}` : ''}.</span>
  </figcaption>
  <div class="plot" bind:this={wrap} aria-hidden="true">
    <div class="tooltip" bind:this={tip} hidden></div>
  </div>
  <details>
    <summary>Show as table</summary>
    <DataTable caption={`${title}, selected days`} hideCaption columns={tableCols} rows={tableRows} />
  </details>
</figure>

<style>
  .chart { margin: 0; display: grid; gap: var(--sp-2); }
  figcaption { display: grid; gap: var(--sp-1); }
  .title { font-weight: 600; }
  .note { font-size: var(--fs-0); color: var(--text-2); }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: var(--sp-1); margin: 0; padding: 0; }
  .legend button { font: inherit; font-size: var(--fs-0); display: inline-flex; align-items: center; gap: 6px; background: var(--surface); color: var(--text-2); border: 1px solid var(--hairline); border-radius: var(--radius); padding: 2px var(--sp-2); cursor: pointer; }
  .legend button[aria-pressed='true'] { color: var(--text); border-color: var(--control-border); font-weight: 600; }
  .key { width: 14px; height: 2px; border-radius: 1px; display: inline-block; }
  .plot { position: relative; width: 100%; }
  .tooltip { position: absolute; top: 8px; z-index: 2; pointer-events: none; background: var(--surface); border: 1px solid var(--hairline); border-radius: var(--radius); padding: var(--sp-2) var(--sp-3); font-size: var(--fs-0); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12); min-width: 180px; }
  .tooltip :global(.tt-head) { color: var(--text-2); margin-bottom: 2px; }
  .tooltip :global(.tt-row) { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .tooltip :global(.tt-key) { width: 12px; height: 2px; display: inline-block; }
  .tooltip :global(strong) { color: var(--text); font-variant-numeric: tabular-nums; }
  .tooltip :global(.tt-name) { color: var(--text-2); }
  details summary { font-size: var(--fs-0); color: var(--accent); cursor: pointer; width: fit-content; }
  details[open] summary { margin-bottom: var(--sp-2); }
</style>
