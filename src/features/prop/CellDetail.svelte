<script lang="ts">
  import { StatTile } from '../../components/ui/index.ts';
  import { money, pct } from '../../lib/format.ts';
  import { percentileOf } from './stats.ts';
  import { daysToFirstPayout } from './combine.ts';
  import { EXPLAIN, attemptsText, riskPct } from './copy.ts';
  import type { Detail } from './detail.ts';

  interface Props {
    detail: Detail;
    attempts: number;
    seed: number;
  }
  let { detail, attempts, seed }: Props = $props();
  const c = $derived(detail.cell);
  const firstPayout = $derived.by(() => {
    const d = daysToFirstPayout(detail.row.phases, detail.col.outcomes, attempts, seed);
    return d.length ? percentileOf(d, 0.5) : null;
  });
</script>

<section class="cell" aria-labelledby="cell-h">
  <h3 id="cell-h">
    {riskPct(c.evalRisk)} in the evaluation, {riskPct(c.fundedRisk)} when funded
    <span class="src">{detail.source === 'full' ? `Full run, ${detail.paths.toLocaleString('en-US')} paths` : `Grid run, ${detail.paths.toLocaleString('en-US')} paths`}</span>
  </h3>
  <div class="tiles">
    <StatTile label="Expected net per trader" value={money(c.net)} explanation={EXPLAIN.net} tone={c.net > 0 ? 'good' : 'bad'} />
    <StatTile label={`Funded within ${attemptsText(attempts)}`} value={pct(c.funded)} explanation={EXPLAIN.funded} />
    <StatTile label="Expected attempts" value={c.expectedAttempts.toFixed(2)} explanation={EXPLAIN.attempts} />
    <StatTile label="At least one payout" value={pct(c.anyPayout)} explanation={EXPLAIN.anyPayout} />
    <StatTile label="Days to first payout, median" value={firstPayout === null ? 'No payouts' : `${Math.round(firstPayout)} days`} explanation={EXPLAIN.firstPayout} />
    <StatTile label="Funded account lost" value={pct(detail.col.lost)} explanation={EXPLAIN.lost} tone={detail.col.lost > 0.5 ? 'bad' : 'neutral'} />
  </div>
  <p class="sum muted">
    {money(c.expectedPayouts)} expected payouts − {money(c.expectedFees)} expected fees{c.expectedRefund > 0 ? ` + ${money(c.expectedRefund)} expected refund` : ''} = {money(c.net)}.
  </p>
</section>

<style>
  .cell { display: grid; gap: var(--sp-3); }
  h3 { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-1) var(--sp-3); }
  .src { font-size: var(--fs-0); font-weight: 500; color: var(--text-2); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--sp-3); }
  .sum { margin: 0; font-size: var(--fs-0); font-variant-numeric: tabular-nums; }
</style>
