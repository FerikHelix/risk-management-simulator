<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { runBatch } from '../../engine/index.ts';
  import { Notice, SavedScenarios } from '../../components/ui/index.ts';
  import { registerScenarioSchema } from '../../lib/share/index.ts';
  import { resolveInitialScenario } from '../../lib/share/load.ts';
  import { getStore, type ScenarioStore } from '../../lib/storage/index.ts';
  import { createAutosave, type Autosave } from '../../lib/storage/autosave.ts';
  import { count } from '../../lib/format.ts';
  import { analyze, runSummary, type Analysis } from './analysis.ts';
  import { NEGATIVE_EDGE } from './copy.ts';
  import { isNonPositiveEdge } from './expectancy.ts';
  import { enabledMethods, toSimConfig } from './methods.ts';
  import { SCENARIO_VERSION, defaultScenario, isSizingScenario, type SizingScenario } from './scenario.ts';
  import { planSweep, summarizeSweep, type SweepResult } from './sweep.ts';
  import InputsPanel from './InputsPanel.svelte';
  import RunBar from './RunBar.svelte';
  import Headline from './Headline.svelte';
  import RankingTable from './RankingTable.svelte';
  import EquityChart from './EquityChart.svelte';
  import DrawdownChart from './DrawdownChart.svelte';
  import MethodDetails from './MethodDetails.svelte';
  import StressView from './StressView.svelte';
  import SweepChart from './SweepChart.svelte';

  registerScenarioSchema<SizingScenario>('sizing', { version: SCENARIO_VERSION, validate: isSizingScenario });

  let s = $state<SizingScenario>(defaultScenario());
  let ready = $state(false);
  let loadMessage = $state<string | undefined>();
  let store: ScenarioStore | null = null;
  let autosave: Autosave | null = null;
  let currentId = $state<string | null>(null);
  let saved: SavedScenarios | undefined = $state();

  let analysis = $state.raw<Analysis | null>(null);
  let ran = $state.raw<SizingScenario | null>(null);
  let running = $state(false);
  let progress = $state(0);
  let runCtl: AbortController | null = null;

  let sweep = $state.raw<SweepResult | null>(null);
  let sweeping = $state(false);
  let sweepProgress = $state(0);
  let sweepCtl: AbortController | null = null;

  let status = $state('');
  let stale = $state(false);
  let selectedId = $state<string | null>(null);

  const snapshot = () => $state.snapshot(s) as SizingScenario;
  const negativeEdge = $derived(isNonPositiveEdge(s));
  const problem = $derived(
    enabledMethods(s).length === 0
      ? 'Switch on at least one method to run.'
      : s.edge.stopPoints.max < s.edge.stopPoints.min
        ? 'The longest stop is shorter than the shortest.'
        : null,
  );

  onMount(() => {
    let alive = true;
    const flush = () => {
      if (document.visibilityState === 'hidden') void autosave?.flush();
    };
    document.addEventListener('visibilitychange', flush);
    (async () => {
      store = await getStore();
      const init = await resolveInitialScenario({
        tool: 'sizing',
        hash: location.hash,
        store,
        defaults: defaultScenario,
        isValidDraft: isSizingScenario,
      });
      if (!alive) return;
      s = init.scenario;
      loadMessage = init.message;
      autosave = createAutosave(store, 'sizing');
      ready = true;
      document.body.dataset.ready = 'true';
    })();
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', flush);
      void autosave?.flush();
    };
  });

  // Draft autosave on every edit after load. Loading a link or draft by itself writes nothing.
  let baseline: string | null = null;
  $effect(() => {
    const json = JSON.stringify(s);
    if (!ready) return;
    untrack(() => {
      if (baseline === null || json === baseline) {
        baseline = json;
        return;
      }
      baseline = json;
      autosave?.schedule(snapshot());
      if (analysis) stale = true;
      // edits make the opened link out of date; drop it so a reload keeps the edits
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    });
  });

  const isAbort = (e: unknown) => (e as Error)?.name === 'AbortError';

  async function run() {
    if (problem) return;
    const snap = snapshot();
    const ids = enabledMethods(snap);
    const ctl = new AbortController();
    runCtl = ctl;
    running = true;
    progress = 0;
    status = '';
    try {
      const results = await runBatch(ids.map((id) => toSimConfig(snap, id)), (f) => (progress = f), ctl.signal);
      const a = analyze(snap, ids, results);
      analysis = a;
      ran = snap;
      stale = false;
      if (!selectedId || !ids.includes(selectedId as never)) selectedId = a.ranking.leader?.id ?? ids[0];
      if (currentId && store) {
        await store.setLastRun(currentId, runSummary(a));
        await saved?.refresh();
      }
    } catch (e) {
      if (isAbort(e)) status = analysis ? 'Run cancelled. The results below are from your previous run.' : 'Run cancelled.';
      else status = `The simulation stopped with an error: ${(e as Error).message}`;
    } finally {
      if (runCtl === ctl) running = false;
    }
  }

  async function findSafe() {
    if (problem) return;
    const snap = snapshot();
    const plan = planSweep(snap);
    const ctl = new AbortController();
    sweepCtl = ctl;
    sweeping = true;
    sweepProgress = 0;
    status = '';
    try {
      const results = await runBatch(plan.configs, (f) => (sweepProgress = f), ctl.signal);
      sweep = summarizeSweep(snap, plan, results);
    } catch (e) {
      if (isAbort(e)) status = 'Sweep cancelled.';
      else status = `The sweep stopped with an error: ${(e as Error).message}`;
    } finally {
      if (sweepCtl === ctl) sweeping = false;
    }
  }
</script>

<div class="sizing">
  <aside class="side">
    <div class="panel">
      <InputsPanel bind:s />
    </div>
    <div class="panel">
      <SavedScenarios
        bind:this={saved}
        bind:currentId
        tool="sizing"
        getScenario={snapshot}
        isValid={isSizingScenario}
        onload={(d) => (s = d as SizingScenario)}
        describeRun={(r) => String(r.metrics.headline ?? '')}
      />
    </div>
  </aside>

  <div class="main" data-testid="results">
    <RunBar
      bind:stress={s.stress}
      {running}
      {progress}
      {sweeping}
      {sweepProgress}
      disabled={!ready || !!problem}
      getScenario={snapshot}
      onrun={run}
      oncancel={() => runCtl?.abort()}
      onsweep={findSafe}
      oncancelSweep={() => sweepCtl?.abort()}
    />

    {#if loadMessage}<Notice kind="warn" ondismiss={() => (loadMessage = undefined)}><p>{loadMessage}</p></Notice>{/if}
    {#if negativeEdge}<Notice kind="warn"><p>{NEGATIVE_EDGE}</p></Notice>{/if}
    {#if problem}<Notice kind="error"><p>{problem}</p></Notice>{/if}
    {#if status}<Notice kind="info" ondismiss={() => (status = '')}><p>{status}</p></Notice>{/if}
    {#if stale && !running}<Notice kind="info"><p>You changed the settings after this run. Press Run to update the results.</p></Notice>{/if}

    {#if analysis && ran}
      <section class="block" aria-labelledby="ranking-h">
        <h2 id="ranking-h" class="visually-hidden">Ranking</h2>
        <Headline ranking={analysis.ranking} goal={analysis.goal} />
        <RankingTable ranking={analysis.ranking} depth={analysis.goal.depth} />
      </section>

      {#if analysis.stress}
        <section class="block"><StressView cases={analysis.stress.cases} summary={analysis.stress.summary} /></section>
      {/if}

      <section class="block" aria-labelledby="charts-h">
        <h2 id="charts-h" class="visually-hidden">Charts</h2>
        <EquityChart
          runs={analysis.runs}
          {selectedId}
          ruinLevel={ran.startBalance * ran.ruinPct}
          onselect={(id) => (selectedId = id)}
        />
        <DrawdownChart runs={analysis.runs} />
      </section>

      <section class="block">
        <MethodDetails runs={analysis.runs} goal={analysis.goal} selectedId={selectedId ?? analysis.runs[0].id} onselect={(id) => (selectedId = id)} />
      </section>
    {:else if !running}
      <p class="empty muted">
        Press Run to compare the methods on {count(s.paths)} simulated paths of {count(s.days)} trading days. Every method gets the same trades.
      </p>
    {/if}

    {#if sweep}
      <section class="block"><SweepChart {sweep} /></section>
    {/if}
  </div>
</div>

<style>
  .sizing { display: grid; grid-template-columns: minmax(280px, 340px) minmax(0, 1fr); gap: var(--sp-5); align-items: start; }
  .side { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); }
  .main { display: grid; gap: var(--sp-5); min-width: 0; }
  .block { display: grid; gap: var(--sp-4); min-width: 0; }
  .empty { margin: var(--sp-4) 0; }
  @media (max-width: 860px) {
    .sizing { grid-template-columns: 1fr; }
  }
</style>
