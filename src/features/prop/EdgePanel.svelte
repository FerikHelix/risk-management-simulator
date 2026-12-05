<script lang="ts">
  import { NumberField } from '../../components/ui/index.ts';
  import type { PropScenario } from './scenario.ts';

  interface Props {
    s: PropScenario;
  }
  let { s = $bindable() }: Props = $props();
  const pct = (v: number) => `${Number((v * 100).toFixed(1))}%`;
</script>

<details class="group">
  <summary><span>Edge: {pct(s.edge.winRate)} wins, {s.edge.avgWinR}R average win</span><span class="change">Change</span></summary>
  <div class="body">
    <p class="muted">Prefilled with typical values. This tool finds a risk level for an edge; it does not judge the edge.</p>
    <NumberField label="Win rate" bind:value={s.edge.winRate} unit="%" scale={100} min={0} max={100} step={1} />
    <NumberField label="Breakeven rate" bind:value={s.edge.breakevenRate} unit="%" scale={100} min={0} max={100} step={1} help="Share of trades closed at entry." />
    <div class="pair">
      <NumberField label="Average win" bind:value={s.edge.avgWinR} unit="R" min={0} step={0.1} />
      <NumberField label="Loss" bind:value={s.edge.lossR} unit="R" min={0} step={0.1} />
    </div>
    <NumberField label="Trade setups per day" bind:value={s.edge.tradesPerDay} min={1} max={100} step={1}
      onchange={(v) => (s.edge.tradesPerDay = Math.max(1, Math.round(v)))} />
  </div>
</details>

<style>
  .group { border-top: 1px solid var(--hairline); padding: var(--sp-2) 0; }
  summary { cursor: pointer; display: flex; justify-content: space-between; gap: var(--sp-2); font-weight: 650; }
  .change { color: var(--accent); font-weight: 500; }
  .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); margin-top: var(--sp-3); }
  .body :global(input[type='text']), .body :global(select) { width: 100%; }
  .body p { margin: 0; font-size: var(--fs-0); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); align-items: start; }
</style>
