<script lang="ts">
  import { NumberField, Select, Toggle } from '../../components/ui/index.ts';
  import { money } from '../../lib/format.ts';
  import { EXPLAIN, pctTrim } from './copy.ts';
  import { METHODS, methodParam } from './methods.ts';
  import { METHOD_IDS, type MethodId, type SizingScenario } from './scenario.ts';

  interface Props {
    s: SizingScenario;
  }
  let { s = $bindable() }: Props = $props();

  const unitName = $derived(s.instrument.kind === 'forex' ? 'pips' : 'points');
  const unitOne = $derived(s.instrument.kind === 'forex' ? 'pip' : 'point');
  const int = (v: number, min = 1) => Math.max(min, Math.round(v));

  const kinds = [
    { value: 'forex', label: 'Forex' },
    { value: 'cfd', label: 'CFD (index, metal)' },
    { value: 'futures', label: 'Futures' },
    { value: 'crypto', label: 'Crypto' },
  ] as const;

  /** What the matched parameter looks like, e.g. "0.33 lots" or "2% of room". */
  function matchedText(id: MethodId): string {
    const p = methodParam(s, id, s.riskPct, true);
    switch (id) {
      case 'fixedLot':
        return `${p} lots`;
      case 'fixedCash':
        return money(p);
      case 'pctBalance':
        return `${pctTrim(p)} of balance`;
      case 'pctRoom':
        return `${pctTrim(p)} of room above ruin`;
      case 'stepDown':
        return `${pctTrim(p)} of balance, ×${s.stepDown.factor} from a ${pctTrim(s.stepDown.thresholdPct)} drawdown`;
    }
  }

  const manualField: Record<MethodId, { label: string; unit: string; scale: number; step: number }> = {
    fixedLot: { label: 'Lot size', unit: 'lots', scale: 1, step: 0.01 },
    fixedCash: { label: 'Risk per trade', unit: 'USD', scale: 1, step: 10 },
    pctBalance: { label: 'Risk per trade', unit: '% of balance', scale: 100, step: 0.25 },
    pctRoom: { label: 'Risk per trade', unit: '% of room', scale: 100, step: 0.25 },
    stepDown: { label: 'Risk per trade', unit: '% of balance', scale: 100, step: 0.25 },
  };
</script>

<div class="inputs">
  <fieldset>
    <legend>Account</legend>
    <NumberField label="Starting balance" bind:value={s.startBalance} unit="USD" min={100} step={1000} />
    <NumberField label="Risk per trade" bind:value={s.riskPct} unit="%" scale={100} min={0.01} max={10} step={0.25}
      help="Share of the starting balance risked on the first trade." />
    <NumberField label="Ruin level" bind:value={s.ruinPct} unit="% of start" scale={100} min={0} max={95} step={5}
      help="A path stops when the balance falls to this level." />
  </fieldset>

  <fieldset>
    <legend>Instrument</legend>
    <Select label="Instrument" bind:value={s.instrument.kind} options={[...kinds]} />
    <NumberField label={`Value per ${unitOne} per lot`} bind:value={s.instrument.valuePerPointPerLot} unit="USD" min={0.0001} step={1} />
    <div class="pair">
      <NumberField label="Lot step" bind:value={s.instrument.lotStep} unit="lots" min={0.0001} step={0.01} />
      <NumberField label="Minimum lot" bind:value={s.instrument.minLot} unit="lots" min={0} step={0.01} />
    </div>
    <Select
      label="Below the minimum lot"
      bind:value={s.instrument.minLotPolicy}
      options={[{ value: 'useMin', label: 'Trade the minimum lot' }, { value: 'skip', label: 'Skip the trade' }]}
    />
    <div class="pair">
      <NumberField label="Commission per lot" bind:value={s.instrument.commissionPerLot} unit="USD" min={0} step={1}
        help="Round turn." />
      <NumberField label="Spread and slippage" bind:value={s.instrument.spreadSlippagePoints} unit={unitName} min={0} step={0.1} />
    </div>
    <div class="pair">
      <NumberField label="Shortest stop" bind:value={s.edge.stopPoints.min} unit={unitName} min={0.1} step={1} />
      <NumberField label="Longest stop" bind:value={s.edge.stopPoints.max} unit={unitName} min={0.1} step={1} />
    </div>
    {#if s.edge.stopPoints.max < s.edge.stopPoints.min}
      <p class="err">The longest stop is shorter than the shortest. Swap them before running.</p>
    {/if}
  </fieldset>

  <details class="edge">
    <summary>
      <span>Edge: {pctTrim(s.edge.winRate, 1)} wins, {s.edge.avgWinR}R average win</span>
      <span class="change">Change</span>
    </summary>
    <p class="muted">Prefilled with typical values. This tool compares sizing; it does not judge the edge.</p>
    <NumberField label="Win rate" bind:value={s.edge.winRate} unit="%" scale={100} min={0} max={100} step={1} />
    <NumberField label="Breakeven rate" bind:value={s.edge.breakevenRate} unit="%" scale={100} min={0} max={100} step={1}
      help="Share of trades closed at entry." />
    <div class="pair">
      <NumberField label="Average win" bind:value={s.edge.avgWinR} unit="R" min={0} step={0.1} />
      <NumberField label="Loss" bind:value={s.edge.lossR} unit="R" min={0} step={0.1} />
    </div>
  </details>

  <fieldset>
    <legend>Simulation</legend>
    <div class="pair">
      <NumberField label="Trading days" bind:value={s.days} unit="days" min={1} max={5000} step={10} onchange={(v) => (s.days = int(v))} />
      <NumberField label="Trades per day" bind:value={s.edge.tradesPerDay} min={1} max={100} step={1}
        onchange={(v) => (s.edge.tradesPerDay = int(v))} />
    </div>
    <div class="pair">
      <NumberField label="Paths" bind:value={s.paths} min={100} max={100000} step={1000} onchange={(v) => (s.paths = int(v, 100))} />
      <NumberField label="Seed" bind:value={s.seed} min={0} max={4294967295} step={1} onchange={(v) => (s.seed = int(v, 0))}
        help="Same seed, same trades." />
    </div>
  </fieldset>

  <fieldset>
    <legend>Drawdown limit</legend>
    <div class="pair">
      <NumberField label="Drawdown depth" bind:value={s.goal.depth} unit="%" scale={100} min={1} max={99} step={1} />
      <NumberField label="Paths allowed to reach it" bind:value={s.goal.maxShare} unit="%" scale={100} min={0} max={100} step={1} />
    </div>
  </fieldset>

  <fieldset>
    <legend>Methods</legend>
    <Toggle label="Match starting risk" bind:checked={s.matchStart} help={EXPLAIN.matchStart} />
    <ul class="methods">
      {#each METHOD_IDS as id (id)}
        <li>
          <Toggle label={METHODS[id].label} bind:checked={s.enabled[id]} />
          {#if s.enabled[id]}
            {#if s.matchStart}
              <p class="param">{matchedText(id)}</p>
            {:else}
              <NumberField label={`${METHODS[id].label}: ${manualField[id].label.toLowerCase()}`} bind:value={s.manual[id]}
                unit={manualField[id].unit} scale={manualField[id].scale} min={0} step={manualField[id].step} />
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
    {#if s.enabled.stepDown}
      <div class="pair">
        <NumberField label="Step down from" bind:value={s.stepDown.thresholdPct} unit="% drawdown" scale={100} min={0.5} max={90} step={1} />
        <NumberField label="Risk while stepped down" bind:value={s.stepDown.factor} unit="×" min={0} max={1} step={0.1} />
      </div>
    {/if}
  </fieldset>
</div>

<style>
  .inputs { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); }
  /* fields fill their column instead of their intrinsic input width */
  .inputs :global(input[type='text']), .inputs :global(select) { width: 100%; }
  fieldset { border: 0; padding: 0; margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); min-width: 0; }
  legend { font-weight: 650; font-size: var(--fs-1); padding: 0; margin-bottom: var(--sp-2); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); align-items: start; }
  .methods { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-3); }
  .param { margin: 2px 0 0; font-size: var(--fs-0); color: var(--text-2); font-variant-numeric: tabular-nums; }
  .edge { display: grid; gap: var(--sp-3); border-top: 1px solid var(--hairline); border-bottom: 1px solid var(--hairline); padding: var(--sp-2) 0; }
  .edge[open] { padding-bottom: var(--sp-3); }
  .edge summary { cursor: pointer; display: flex; justify-content: space-between; gap: var(--sp-2); font-weight: 600; }
  .edge[open] summary { margin-bottom: var(--sp-3); }
  .change { color: var(--accent); font-weight: 500; }
  .edge p { font-size: var(--fs-0); margin: 0 0 var(--sp-3); }
  .err { color: var(--bad); font-size: var(--fs-0); margin: 0; }
</style>
