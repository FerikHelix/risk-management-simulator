<script lang="ts">
  import { Select, StatTile } from '../../components/ui/index.ts';
  import { count, money, pct } from '../../lib/format.ts';
  import { EXPLAIN, pctTrim } from './copy.ts';
  import type { MethodRun } from './analysis.ts';
  import { meetsGoal } from './rank.ts';
  import type { Goal } from './scenario.ts';

  interface Props {
    runs: MethodRun[];
    goal: Goal;
    selectedId: string;
    onselect: (id: string) => void;
  }
  let { runs, goal, selectedId, onselect }: Props = $props();

  const run = $derived(runs.find((r) => r.id === selectedId) ?? runs[0]);
  const m = $derived(run.metrics);
  const share = (n: number) => (m.tradesTaken + m.skippedTrades > 0 ? ` (${pct(n / (m.tradesTaken + m.skippedTrades), 2)})` : '');
</script>

<section class="details" aria-labelledby="details-h">
  <div class="head">
    <h3 id="details-h">Details for {run.label}</h3>
    <Select label="Method" value={run.id} options={runs.map((r) => ({ value: r.id, label: r.label }))} onchange={onselect} />
  </div>
  <div class="tiles">
    <StatTile label="Median ending balance" value={money(m.medianEnd)} explanation={EXPLAIN.medianEnd} />
    <StatTile label="5th percentile ending balance" value={money(m.p5End)} explanation={EXPLAIN.p5End} />
    <StatTile label="Median maximum drawdown" value={pct(m.medianMaxDd)} explanation={EXPLAIN.medianMaxDd} />
    <StatTile
      label={`Paths reaching a ${pctTrim(goal.depth)} drawdown`}
      value={pct(m.shareReachingDepth)}
      explanation={EXPLAIN.shareReachingDepth}
      tone={meetsGoal(m, goal) ? 'good' : 'bad'}
    />
    <StatTile label="Chance of ruin" value={pct(m.ruinShare)} explanation={EXPLAIN.ruinShare} tone={m.ruinShare > 0 ? 'bad' : 'neutral'} />
    <StatTile label="Longest losing streak" value={`${Math.round(m.streakMedian)} median, ${Math.round(m.streakP95)} at the 95th`} explanation={EXPLAIN.streak} />
    <StatTile
      label="Realized risk per trade"
      value={`${pct(m.realizedRisk.min, 2)} to ${pct(m.realizedRisk.max, 2)}, median ${pct(m.realizedRisk.median, 2)}`}
      explanation={EXPLAIN.realizedRisk}
    />
    <StatTile label="Over-risk trades" value={`${count(m.overRiskTrades)}${share(m.overRiskTrades)}`} explanation={EXPLAIN.overRisk} />
    <StatTile label="Skipped trades" value={`${count(m.skippedTrades)}${share(m.skippedTrades)}`} explanation={EXPLAIN.skipped} />
  </div>
</section>

<style>
  .details { display: grid; gap: var(--sp-3); }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: var(--sp-3); }
  .head h3 { margin: 0; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--sp-3); }
</style>
