<script lang="ts">
  import { FanChart, Histogram, StatTile } from '../../components/ui/index.ts';
  import { pct } from '../../lib/format.ts';
  import { CAUSE_LABEL, EXPLAIN, riskPct } from './copy.ts';
  import type { Detail } from './detail.ts';
  import { CAUSES } from './outcomes.ts';
  import { amountOf, type PhaseRules } from './scenario.ts';
  import { pmfSamples } from './stats.ts';

  interface Props {
    detail: Detail;
    phases: PhaseRules[];
  }
  let { detail, phases }: Props = $props();
  const row = $derived(detail.row);
  let selectedPhase = $state('p0');
  const k = $derived(Math.min(Number(selectedPhase.slice(1)), row.phases.length - 1));

  const series = $derived(row.phases.map((o, i) => ({ id: `p${i}`, label: `Phase ${i + 1}`, slot: i + 1, bands: o.result.bands })));
  const refLines = $derived.by(() => {
    const r = phases[k];
    if (!r) return [];
    return [
      { value: r.size + amountOf(r.target, r.size), label: 'Target' },
      { value: r.size - amountOf(r.maxLoss, r.size), label: r.maxLoss.style === 'static' ? 'Breach level' : 'Starting breach level' },
    ];
  });
  const causes = $derived(CAUSES.map((c) => ({ c, label: CAUSE_LABEL[c], v: row.attempt[c] })));
  const days = $derived(pmfSamples(row.daysPmf));
</script>

<section class="eval" aria-labelledby="eval-h">
  <h3 id="eval-h">Evaluation at {riskPct(row.risk)} risk</h3>
  <div class="tiles">
    <StatTile label="Pass every phase in one attempt" value={`${pct(row.attempt.pass)} ± ${(row.passCi * 100).toFixed(1)} pts`} explanation={EXPLAIN.pass} />
    {#if row.phaseStats.length > 1}
      <StatTile label="Pass by phase" value={row.phaseStats.map((p) => pct(p.pass)).join(', then ')} explanation="Phase 2 is counted among traders who passed phase 1." />
    {/if}
    <StatTile label="Trading days to pass" value={row.daysMedian === null ? 'No passes' : `${row.daysMedian} median, ${row.daysP90} at the 90th`} explanation={EXPLAIN.daysToPass} />
  </div>

  <figure class="causes">
    <figcaption class="title">How one attempt ends</figcaption>
    <table>
      <caption class="visually-hidden">Share of attempts by outcome; the rows add up to 100%</caption>
      <tbody>
        {#each causes as x (x.c)}
          <tr>
            <th scope="row">{x.label}</th>
            <td class="bar-cell" aria-hidden="true"><span class="bar" class:pass={x.c === 'pass'} style:width={`${(x.v * 100).toFixed(2)}%`}></span></td>
            <td class="num">{pct(x.v)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </figure>

  {#if days.length}
    <Histogram title="Trading days to pass, among passes" xLabel="Trading days" format={(v) => String(Math.round(v))}
      series={[{ id: 'days', label: 'Days to pass', slot: 1, values: days }]} bins={Math.min(30, Math.max(5, (row.daysP90 ?? 10) + 5))} />
  {/if}

  <FanChart title="Evaluation balance, by phase" {series} selectedId={selectedPhase} onselect={(id) => (selectedPhase = id)} {refLines} height={280} />
  <p class="muted note">Each path stops moving once it passes or breaches.</p>
</section>

<style>
  .eval { display: grid; gap: var(--sp-4); min-width: 0; }
  h3 { margin: 0; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--sp-3); }
  .causes { margin: 0; display: grid; gap: var(--sp-2); }
  .title { font-weight: 600; }
  .causes table { width: 100%; }
  .causes th { font-weight: 500; color: var(--text); font-size: var(--fs-0); white-space: normal; }
  .bar-cell { width: 45%; padding-left: var(--sp-3); }
  .bar { display: block; height: 10px; border-radius: 2px; background: var(--div-neg); min-width: 1px; }
  .bar.pass { background: var(--div-pos); }
  .note { margin: 0; font-size: var(--fs-0); }
</style>
