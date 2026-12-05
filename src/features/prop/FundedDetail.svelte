<script lang="ts">
  import { FanChart, Histogram, StatTile } from '../../components/ui/index.ts';
  import { money, pct } from '../../lib/format.ts';
  import { EXPLAIN, riskPct } from './copy.ts';
  import type { Detail } from './detail.ts';
  import { amountOf, type FundedRules } from './scenario.ts';

  interface Props {
    detail: Detail;
    rules: FundedRules;
  }
  let { detail, rules }: Props = $props();
  const col = $derived(detail.col);
  const paid = $derived(col.outcomes.trader.filter((v) => v > 0));
</script>

<section class="funded" aria-labelledby="funded-h">
  <h3 id="funded-h">Funded account at {riskPct(col.risk)} risk</h3>
  <div class="tiles">
    <StatTile label="Paid to you per funded account" value={money(col.payoutIfFunded)} explanation={EXPLAIN.payoutIfFunded} />
    <StatTile label="At least one payout" value={pct(col.q1)} explanation={EXPLAIN.q1} />
    <StatTile label="Account lost within the horizon" value={pct(col.lost)} explanation={EXPLAIN.lost} tone={col.lost > 0.5 ? 'bad' : 'neutral'} />
  </div>
  {#if paid.length}
    <Histogram title="Total paid to you, among funded accounts with a payout" xLabel="Total payouts" format={(v) => money(v)}
      series={[{ id: 'paid', label: 'Total payouts', slot: 2, values: paid }]} />
  {:else}
    <p class="muted">No funded account reached a payout at this risk.</p>
  {/if}
  <FanChart title="Funded balance after payouts" series={[{ id: 'f', label: 'Funded', slot: 2, bands: col.outcomes.result.bands }]}
    refLines={[{ value: rules.size - amountOf(rules.maxLoss, rules.size), label: rules.maxLoss.style === 'static' ? 'Breach level' : 'Starting breach level' }]}
    height={260} />
  <p class="muted note">Payouts lower the balance, so the line shows what stays in the account.</p>
</section>

<style>
  .funded { display: grid; gap: var(--sp-4); min-width: 0; }
  h3 { margin: 0; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--sp-3); }
  .note { margin: 0; font-size: var(--fs-0); }
</style>
