<script lang="ts">
  import { NumberField, Select } from '../../components/ui/index.ts';
  import { EXPLAIN } from './copy.ts';
  import type { PropScenario } from './scenario.ts';

  interface Props {
    s: PropScenario;
  }
  let { s = $bindable() }: Props = $props();
  const unitName = $derived(s.instrument.kind === 'forex' ? 'pips' : 'points');
  const unitOne = $derived(s.instrument.kind === 'forex' ? 'pip' : 'point');
</script>

<details class="group">
  <summary><span>Realism and costs</span><span class="change">Change</span></summary>
  <div class="body">
    <NumberField label="Favourable move on losing trades" bind:value={s.excursions.loserMfeR} unit="R on average" min={0} max={5} step={0.05}
      help={`${EXPLAIN.excursionLoser} Default 0.3R.`} />
    <NumberField label="Adverse move on winning trades" bind:value={s.excursions.winnerMaeR} unit="R on average" min={0} max={5} step={0.05}
      help={`${EXPLAIN.excursionWinner} Default 0.4R.`} />
    <Select label="Instrument" bind:value={s.instrument.kind}
      options={[{ value: 'forex', label: 'Forex' }, { value: 'cfd', label: 'CFD (index, metal)' }, { value: 'futures', label: 'Futures' }, { value: 'crypto', label: 'Crypto' }]} />
    <NumberField label={`Value per ${unitOne} per lot`} bind:value={s.instrument.valuePerPointPerLot} unit="USD" min={0.0001} step={1} />
    <div class="pair">
      <NumberField label="Lot step" bind:value={s.instrument.lotStep} unit="lots" min={0.0001} step={0.01} />
      <NumberField label="Minimum lot" bind:value={s.instrument.minLot} unit="lots" min={0} step={0.01} />
    </div>
    <Select label="Below the minimum lot" bind:value={s.instrument.minLotPolicy}
      options={[{ value: 'useMin', label: 'Trade the minimum lot' }, { value: 'skip', label: 'Skip the trade' }]} />
    <div class="pair">
      <NumberField label="Commission per lot" bind:value={s.instrument.commissionPerLot} unit="USD" min={0} step={1} help="Round turn." />
      <NumberField label="Spread and slippage" bind:value={s.instrument.spreadSlippagePoints} unit={unitName} min={0} step={0.1} />
    </div>
    <div class="pair">
      <NumberField label="Shortest stop" bind:value={s.edge.stopPoints.min} unit={unitName} min={0.1} step={1} />
      <NumberField label="Longest stop" bind:value={s.edge.stopPoints.max} unit={unitName} min={0.1} step={1} />
    </div>
  </div>
</details>

<style>
  .group { border-top: 1px solid var(--hairline); padding: var(--sp-2) 0; }
  summary { cursor: pointer; display: flex; justify-content: space-between; gap: var(--sp-2); font-weight: 650; }
  .change { color: var(--accent); font-weight: 500; }
  .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); margin-top: var(--sp-3); }
  .body :global(input[type='text']), .body :global(select) { width: 100%; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); align-items: start; }
</style>
