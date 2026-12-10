<script lang="ts">
  import { onMount } from 'svelte';
  import { DataTable } from '../../components/ui/index.ts';
  import { onThemeChange } from '../../components/ui/chart-theme.ts';
  import { money } from '../../lib/format.ts';
  import { TIES_NOTE, riskPct, share0 } from './copy.ts';
  import type { GridResult } from './grid.ts';

  interface Props {
    grid: GridResult;
    selected: { i: number; j: number } | null;
    onselect: (i: number, j: number) => void;
  }
  let { grid, selected, onselect }: Props = $props();

  let tokens = $state({ neg: '#dc3c3d', mid: '#efefef', pos: '#2370cd' });
  const readTokens = () => {
    const cs = getComputedStyle(document.documentElement);
    tokens = { neg: cs.getPropertyValue('--div-neg').trim(), mid: cs.getPropertyValue('--div-mid').trim(), pos: cs.getPropertyValue('--div-pos').trim() };
  };
  onMount(() => {
    readTokens();
    return onThemeChange(() => requestAnimationFrame(readTokens));
  });

  const rgb = (hex: string) => [0, 2, 4].map((k) => parseInt(hex.replace('#', '').slice(k, k + 2), 16));
  const lum = ([r, g, b]: number[]) => {
    const f = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  /**
   * Diverging fill centred on $0, and whichever of near-black or white text reads better on it.
   * Mid-luminance fills fail WCAG AA with both inks, so those fills are darkened just enough
   * for white text to pass rather than shipping unreadable cells.
   */
  function paint(net: number, maxAbs: number) {
    const t = maxAbs > 0 ? Math.min(1, Math.abs(net) / maxAbs) : 0;
    const end = rgb(net >= 0 ? tokens.pos : tokens.neg);
    const mid = rgb(tokens.mid);
    let c = mid.map((m, k) => Math.round(m + (end[k] - m) * t));
    const white = lum([255, 255, 255]);
    const black = lum([17, 17, 17]);
    let L = lum(c);
    let ink = contrast(L, white) >= contrast(L, black) ? '#ffffff' : '#111111';
    if (Math.max(contrast(L, white), contrast(L, black)) < 4.6) {
      while (contrast(lum(c), white) < 4.6) c = c.map((v) => Math.round(v * 0.98));
      ink = '#ffffff';
    }
    return { bg: `rgb(${c.join(', ')})`, ink };
  }

  const maxAbs = $derived(Math.max(1, ...grid.cells.flat().map((c) => Math.abs(c.net))));
  const compact = (v: number) => {
    const a = Math.abs(v);
    const s = v < 0 ? '−' : '';
    if (a >= 10_000) return `${s}$${Math.round(a / 1000)}k`;
    if (a >= 1_000) return `${s}$${(a / 1000).toFixed(1)}k`;
    return `${s}$${Math.round(a)}`;
  };

  const tableRows = $derived(
    grid.cells.flat().map((c) => ({
      pair: `${riskPct(c.evalRisk)} / ${riskPct(c.fundedRisk)}`,
      net: c.net,
      funded: c.funded,
      mark: c.best ? 'Best' : c.tied ? 'Tied with best' : '',
    })),
  );
</script>

<figure class="heat">
  <figcaption>
    <span class="title">Expected net result per trader</span>
    <span class="note">Rows: evaluation risk. Columns: funded risk. Blue makes money, red loses it. {TIES_NOTE}</span>
  </figcaption>
  <div class="scroll">
    <table>
      <caption class="visually-hidden">Expected net result per trader by evaluation risk and funded risk</caption>
      <thead>
        <tr>
          <th scope="col"><span class="corner">Eval ↓ Funded →</span></th>
          {#each grid.cols as c (c.risk)}<th scope="col">{riskPct(c.risk)}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each grid.cells as row, i (i)}
          <tr>
            <th scope="row">{riskPct(grid.rows[i].risk)}</th>
            {#each row as c (c.j)}
              {@const p = paint(c.net, maxAbs)}
              <td>
                <button
                  type="button"
                  class:best={c.best}
                  class:tied={c.tied}
                  aria-pressed={selected?.i === c.i && selected?.j === c.j}
                  aria-label={`Evaluation ${riskPct(c.evalRisk)}, funded ${riskPct(c.fundedRisk)}: expected net ${money(c.net)}, ${share0(c.funded)} funded${c.best ? ', best' : c.tied ? ', tied with best' : ''}`}
                  style:background={p.bg}
                  style:color={p.ink}
                  onclick={() => onselect(c.i, c.j)}>{compact(c.net)}</button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <details>
    <summary>Show as table</summary>
    <DataTable caption="Every risk pair" hideCaption rows={tableRows}
      columns={[
        { key: 'pair', label: 'Evaluation / funded risk', sortable: true },
        { key: 'net', label: 'Expected net', sortable: true, format: (v) => money(v as number) },
        { key: 'funded', label: 'Funded within the attempts', sortable: true, format: (v) => share0(v as number) },
        { key: 'mark', label: 'Note' },
      ]} />
  </details>
</figure>

<style>
  .heat { margin: 0; display: grid; gap: var(--sp-2); }
  figcaption { display: grid; gap: var(--sp-1); }
  .title { font-weight: 600; }
  .note { font-size: var(--fs-0); color: var(--text-2); }
  .scroll { overflow-x: auto; }
  table { border-collapse: separate; border-spacing: 3px; width: auto; }
  th { font-size: var(--fs-0); padding: 2px 6px; border: 0; text-align: right; }
  thead th { text-align: center; }
  .corner { font-weight: 500; white-space: nowrap; }
  td { padding: 0; border: 0; }
  td button { font: inherit; font-size: var(--fs-0); font-variant-numeric: tabular-nums; font-weight: 600; width: 72px; height: 36px; border: 2px solid transparent; border-radius: 4px; cursor: pointer; }
  td button.tied { border-style: dashed; border-color: var(--text); }
  td button.best { border-color: var(--text); border-width: 3px; }
  td button[aria-pressed='true'] { outline: 2px solid var(--focus); outline-offset: 2px; }
  details summary { font-size: var(--fs-0); color: var(--accent); cursor: pointer; width: fit-content; }
  details[open] summary { margin-bottom: var(--sp-2); }
</style>
