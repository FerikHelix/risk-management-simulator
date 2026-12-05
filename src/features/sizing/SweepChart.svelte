<script lang="ts">
  import { onMount } from 'svelte';
  import uPlot from 'uplot';
  import 'uplot/dist/uPlot.min.css';
  import { DataTable } from '../../components/ui/index.ts';
  import { onThemeChange, readChartTheme, tooltipRow } from '../../components/ui/chart-theme.ts';
  import { pct } from '../../lib/format.ts';
  import { NO_SAFE_LEVEL, limitText, pctTrim, sweepNote } from './copy.ts';
  import { SWEEP_LEVELS, type SweepResult } from './sweep.ts';

  interface Props {
    sweep: SweepResult;
    height?: number;
  }
  let { sweep, height = 280 }: Props = $props();

  let wrap: HTMLDivElement;
  let tip: HTMLDivElement;
  let plot: uPlot | null = null;
  let themeTick = $state(0);

  function build() {
    plot?.destroy();
    plot = null;
    if (!wrap || sweep.lines.length === 0) return;
    const t = readChartTheme();
    const x = SWEEP_LEVELS.map((l) => l * 100);
    const maxY = Math.max(sweep.maxShare * 1.5, ...sweep.lines.flatMap((l) => l.shares), 0.01);
    const axis = (label: string): uPlot.Axis => ({
      stroke: t.text2, font: t.font, labelFont: t.font, label,
      grid: { stroke: t.grid, width: 1 }, ticks: { stroke: t.axis, width: 1, size: 4 },
    });
    plot = new uPlot(
      {
        width: wrap.clientWidth,
        height,
        legend: { show: false },
        cursor: { y: false, points: { size: 6 }, drag: { x: false, y: false } },
        scales: { x: { time: false, range: () => [0, x[x.length - 1] + 0.1] }, y: { range: () => [0, Math.min(1, maxY * 1.08)] } },
        axes: [
          { ...axis('Risk per trade'), values: (_u, vals) => vals.map((v) => `${Number(v.toFixed(2))}%`) },
          { ...axis(`Paths reaching ${pctTrim(sweep.depth)}`), size: 60, values: (_u, vals) => vals.map((v) => pct(v, 0)) },
        ],
        series: [
          {},
          ...sweep.lines.map((l) => ({ stroke: t.series[l.slot - 1], width: 2, points: { show: true, size: 5, fill: t.series[l.slot - 1] } })),
        ],
        hooks: {
          draw: [
            (u) => {
              const ctx = u.ctx;
              ctx.save();
              const y = Math.round(u.valToPos(sweep.maxShare, 'y', true)) + 0.5;
              ctx.strokeStyle = t.text2;
              ctx.setLineDash([4, 4]);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(u.bbox.left, y);
              ctx.lineTo(u.bbox.left + u.bbox.width, y);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.font = t.font;
              ctx.fillStyle = t.text2;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'alphabetic';
              ctx.fillText(`Your limit ${pctTrim(sweep.maxShare, 1)}`, u.bbox.left + 6, y - 5);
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
              head.textContent = `Risk ${pctTrim(SWEEP_LEVELS[idx])}`;
              tip.append(head);
              for (const l of sweep.lines) tip.append(tooltipRow(t.series[l.slot - 1], pct(l.shares[idx]), l.label));
              tip.hidden = false;
              const left = u.cursor.left + u.over.offsetLeft;
              const flip = left > wrap.clientWidth - 220;
              tip.style.left = `${flip ? left - 12 : left + 12}px`;
              tip.style.transform = flip ? 'translateX(-100%)' : '';
            },
          ],
        },
      },
      [x, ...sweep.lines.map((l) => l.shares)] as uPlot.AlignedData,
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
    void [sweep, height, themeTick];
    build();
  });

  const tableRows = $derived(
    SWEEP_LEVELS.map((level, i) => {
      const row: Record<string, string> = { level: pctTrim(level) };
      for (const l of sweep.lines) row[l.id] = pct(l.shares[i]);
      return row;
    }),
  );
  const tableCols = $derived([{ key: 'level', label: 'Risk per trade' }, ...sweep.lines.map((l) => ({ key: l.id, label: l.label }))]);
</script>

<section class="sweep" aria-labelledby="sweep-h">
  <h3 id="sweep-h">Highest risk meeting your limit</h3>
  <p class="muted">{limitText(sweep.depth, sweep.maxShare)} {sweepNote(sweep.paths)}</p>
  <ul class="safe">
    {#each sweep.lines as l (l.id)}
      <li>
        <span class="key" style:background={`var(--series-${l.slot})`}></span>
        <span class="name">{l.label}</span>
        <strong class="num">{l.highestSafe === null ? NO_SAFE_LEVEL : pctTrim(l.highestSafe)}</strong>
      </li>
    {/each}
  </ul>
  <figure class="chart">
    <figcaption>
      <span class="title">Share of paths reaching a {pctTrim(sweep.depth)} drawdown, by risk per trade</span>
      <span class="note">Dashed line: your limit. Points below it meet the limit.</span>
    </figcaption>
    <div class="plot" bind:this={wrap} aria-hidden="true">
      <div class="tooltip" bind:this={tip} hidden></div>
    </div>
    <details>
      <summary>Show as table</summary>
      <DataTable caption="Share of paths reaching the drawdown depth at each risk level" hideCaption columns={tableCols} rows={tableRows} />
    </details>
  </figure>
</section>

<style>
  .sweep { display: grid; gap: var(--sp-3); }
  .sweep h3 { margin: 0; }
  .sweep p { margin: 0; font-size: var(--fs-0); }
  .safe { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--sp-2) var(--sp-4); }
  .safe li { display: flex; align-items: center; gap: var(--sp-2); }
  .safe .name { color: var(--text-2); flex: 1; }
  .key { width: 14px; height: 2px; border-radius: 1px; display: inline-block; }
  .chart { margin: 0; display: grid; gap: var(--sp-2); }
  figcaption { display: grid; gap: var(--sp-1); }
  .title { font-weight: 600; }
  .note { font-size: var(--fs-0); color: var(--text-2); }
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
