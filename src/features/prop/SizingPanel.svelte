<script lang="ts">
  import { NumberField, Select, Toggle } from '../../components/ui/index.ts';
  import { levels, type PropScenario } from './scenario.ts';

  interface Props {
    s: PropScenario;
  }
  let { s = $bindable() }: Props = $props();
  const nEval = $derived(levels(s.grid.eval).length);
  const nFunded = $derived(levels(s.grid.funded).length);
</script>

<fieldset>
  <legend>Sizing</legend>
  <Select label="Size each trade from" bind:value={s.basis}
    options={[
      { value: 'room', label: 'Room above the breach level' },
      { value: 'balance', label: 'Balance' },
      { value: 'cash', label: 'Fixed cash amount' },
    ]}
    help="Every risk you enter is the first trade's risk as a share of account size." />
  <Toggle label="Cap risk to the daily room" bind:checked={s.capToDailyRoom}
    help="Never risk more than the daily loss room left, split over the trades left today." />
  <Toggle label="Own daily stop" checked={s.dailyStop !== null} onchange={(on) => (s.dailyStop = on ? 0.02 : null)}
    help="Stop for the day after this realized loss." />
  {#if s.dailyStop !== null}
    <NumberField label="Stop after losing" bind:value={s.dailyStop} unit="% of account" scale={100} min={0.1} max={100} step={0.5} />
  {/if}
  <div class="pair">
    <NumberField label="Most trades per day" bind:value={s.tradeCap} min={1} max={100} step={1}
      onchange={(v) => (s.tradeCap = Math.max(1, Math.round(v)))} />
    <NumberField label="Holding risk" bind:value={s.holdRisk} unit="%" scale={100} min={0} max={5} step={0.05}
      help="Per trade while waiting for minimum days." />
  </div>
</fieldset>

<fieldset>
  <legend>Risk grid</legend>
  <p class="muted note">Risk on the first trade, as a share of account size. {nEval} × {nFunded} pairs.</p>
  <div class="trio">
    <NumberField label="Evaluation from" bind:value={s.grid.eval.from} unit="%" scale={100} min={0.05} max={10} step={0.25} />
    <NumberField label="Evaluation to" bind:value={s.grid.eval.to} unit="%" scale={100} min={0.05} max={10} step={0.25} />
    <NumberField label="Evaluation step" bind:value={s.grid.eval.step} unit="%" scale={100} min={0.05} max={5} step={0.05} />
  </div>
  <div class="trio">
    <NumberField label="Funded from" bind:value={s.grid.funded.from} unit="%" scale={100} min={0.05} max={10} step={0.25} />
    <NumberField label="Funded to" bind:value={s.grid.funded.to} unit="%" scale={100} min={0.05} max={10} step={0.25} />
    <NumberField label="Funded step" bind:value={s.grid.funded.step} unit="%" scale={100} min={0.05} max={5} step={0.05} />
  </div>
  <div class="pair">
    <NumberField label="Paths per grid level" bind:value={s.paths} min={100} max={50000} step={500}
      onchange={(v) => (s.paths = Math.max(100, Math.round(v)))} />
    <NumberField label="Seed" bind:value={s.seed} min={0} max={4294967295} step={1}
      onchange={(v) => (s.seed = Math.max(0, Math.round(v)))} help="Same seed, same trades." />
  </div>
</fieldset>

<style>
  fieldset { border: 0; padding: 0; margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); min-width: 0; }
  fieldset :global(input[type='text']), fieldset :global(select) { width: 100%; }
  legend { font-weight: 650; padding: 0; margin-bottom: var(--sp-2); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); align-items: start; }
  .trio { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-2); align-items: start; }
  .note { margin: 0; font-size: var(--fs-0); }
</style>
