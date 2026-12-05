<script lang="ts">
  import { onMount } from 'svelte';
  import {
    DataTable, FanChart, Histogram, Notice, NumberField, RunButton, SavedScenarios, Select, ShareButton, StatTile, Toggle,
  } from '../ui/index.ts';
  import { runSimulation, DEFAULT_EDGE, DEFAULT_INSTRUMENT, type SimResult } from '../../engine/index.ts';
  import { registerScenarioSchema } from '../../lib/share/index.ts';
  import { resolveInitialScenario } from '../../lib/share/load.ts';
  import { getStore } from '../../lib/storage/index.ts';
  import { money, pct } from '../../lib/format.ts';

  interface Demo { risk: number; winRate: number; method: 'pctBalance' | 'fixedCash'; stress: boolean; seed: number }
  const isDemo = (d: unknown): d is Demo =>
    !!d && typeof (d as Demo).risk === 'number' && typeof (d as Demo).winRate === 'number' && typeof (d as Demo).seed === 'number';
  // The kitchen sink borrows the 'sizing' tool id for storage and sharing checks.
  registerScenarioSchema<Demo>('sizing', { version: 1, validate: isDemo });

  let s = $state<Demo>({ risk: 0.01, winRate: 0.5, method: 'pctBalance', stress: false, seed: 7 });
  let running = $state(false);
  let progress = $state(0);
  let result = $state<SimResult | null>(null);
  let message = $state<string | undefined>();
  let selected = $state<string | null>(null);
  let controller: AbortController | null = null;

  onMount(async () => {
    const init = await resolveInitialScenario({
      tool: 'sizing', hash: location.hash, store: await getStore(),
      defaults: () => ({ ...s }), isValidDraft: isDemo,
    });
    s = init.scenario;
    message = init.message;
    document.body.dataset.ready = 'true';
  });

  async function run() {
    controller = new AbortController();
    running = true;
    progress = 0;
    try {
      result = await runSimulation(
        {
          startBalance: 10_000, days: 120, paths: 2000, seed: s.seed,
          edge: { ...DEFAULT_EDGE, winRate: s.winRate }, instrument: DEFAULT_INSTRUMENT,
          sizing: { base: s.method === 'pctBalance' ? { kind: 'pctBalance', pct: s.risk } : { kind: 'fixedCash', amount: s.risk * 10_000 } },
          ruleset: { id: 'personal', config: { ruinPct: 0.5 } },
          stressTest: s.stress,
        },
        (f) => (progress = f),
        controller.signal,
      );
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw e;
    } finally {
      running = false;
    }
  }

  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const fan = $derived(
    result
      ? [
          { id: 'base', label: 'Base', slot: 1, bands: result.bands },
          ...(result.variants ?? []).map((v, i) => ({ id: `v${i}`, label: v.label, slot: i + 2, bands: v.result.bands })),
        ]
      : [],
  );
</script>

<h1>Kitchen sink</h1>
{#if message}<Notice kind="warn"><p>{message}</p></Notice>{/if}
<div class="grid">
  <div class="panel inputs">
    <NumberField label="Risk per trade" bind:value={s.risk} unit="%" scale={100} min={0.01} max={10} step={0.25} help="Share of the balance risked on each trade." />
    <NumberField label="Win rate" bind:value={s.winRate} unit="%" scale={100} min={0} max={100} step={1} />
    <Select label="Sizing method" bind:value={s.method} options={[{ value: 'pctBalance', label: '% of balance' }, { value: 'fixedCash', label: 'Fixed cash' }]} />
    <Toggle label="Stress test" bind:checked={s.stress} help="Also run at win rate -5 and +5 points." />
    <RunButton {running} {progress} onrun={run} oncancel={() => controller?.abort()} />
    <ShareButton tool="sizing" getScenario={() => $state.snapshot(s)} />
    <SavedScenarios tool="sizing" getScenario={() => $state.snapshot(s)} isValid={isDemo} onload={(d) => (s = d as Demo)} />
  </div>
  <div class="results" data-testid="results">
    {#if result}
      <div class="tiles">
        <StatTile label="Median ending balance" value={money(median(result.paths.map((p) => p.finalBalance)))} explanation="Half of the simulated paths ended above this balance." />
        <StatTile label="Chance of ruin" value={pct(result.paths.filter((p) => p.events.some((e) => e.type === 'ruin')).length / result.paths.length)} explanation="Share of simulated paths where the balance fell to your ruin level." tone="bad" />
      </div>
      <FanChart title="Balance over time" series={fan} selectedId={selected} onselect={(id) => (selected = id)} refLines={[{ value: 5000, label: 'Ruin level' }]} />
      <Histogram title="Maximum drawdown" xLabel="Maximum drawdown" format={(v) => pct(v, 0)} series={[{ id: 'base', label: 'Base', slot: 1, values: result.paths.map((p) => p.maxDdPct) }, ...(result.variants ?? []).map((v, i) => ({ id: `v${i}`, label: v.label, slot: i + 2, values: v.result.paths.map((p) => p.maxDdPct) }))]} />
      <DataTable caption="First five paths" columns={[{ key: 'path', label: 'Path', sortable: true }, { key: 'end', label: 'Ending balance', sortable: true, format: (v) => money(v as number) }, { key: 'dd', label: 'Max drawdown', sortable: true, format: (v) => pct(v as number) }]} rows={result.paths.slice(0, 5).map((p, i) => ({ path: i + 1, end: p.finalBalance, dd: p.maxDdPct }))} />
    {/if}
  </div>
</div>

<style>
  .grid { display: grid; grid-template-columns: minmax(260px, 320px) 1fr; gap: var(--sp-5); align-items: start; }
  .inputs { display: grid; gap: var(--sp-4); }
  .results { display: grid; gap: var(--sp-5); min-width: 0; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--sp-3); }
  @media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }
</style>
