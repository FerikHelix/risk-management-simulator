<script lang="ts">
  import { Notice } from '../../components/ui/index.ts';
  import { pctTrim } from './copy.ts';
  import type { StressCase, StressSummary } from './rank.ts';

  interface Props {
    cases: StressCase[];
    summary: StressSummary;
  }
  let { cases, summary }: Props = $props();
  const ordered = $derived([...cases].sort((a, b) => a.winRate - b.winRate));
</script>

<section class="stress" aria-labelledby="stress-h">
  <h3 id="stress-h">Ranking if your win rate is off by 5 points</h3>
  <Notice kind={summary.same ? 'info' : 'warn'}><p>{summary.message}</p></Notice>
  <div class="cols">
    {#each ordered as c (c.winRate)}
      <div class="col">
        <h4>Win rate {pctTrim(c.winRate, 1)}{c.label === 'Base' ? ' (yours)' : ''}</h4>
        {#if !c.ranking.leader}<p class="none">No method meets the limit.</p>{/if}
        <ol>
          {#each c.ranking.rows as r (r.metrics.id)}
            {#if r.meets}
              <li>{r.metrics.label}</li>
            {/if}
          {/each}
        </ol>
        {#if c.ranking.rows.some((r) => !r.meets)}
          <p class="breaks">
            Breaks the limit: {c.ranking.rows.filter((r) => !r.meets).map((r) => r.metrics.label).join(', ')}
          </p>
        {/if}
      </div>
    {/each}
  </div>
</section>

<style>
  .stress { display: grid; gap: var(--sp-3); }
  .stress h3 { margin: 0; }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--sp-3); }
  .col { border: 1px solid var(--hairline); border-radius: var(--radius); padding: var(--sp-3); background: var(--surface); }
  h4 { margin: 0 0 var(--sp-2); font-size: var(--fs-1); }
  ol { margin: 0; padding-left: 1.4em; display: grid; gap: 2px; }
  .breaks { margin: var(--sp-2) 0 0; font-size: var(--fs-0); color: var(--bad); }
</style>
