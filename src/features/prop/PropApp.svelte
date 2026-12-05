<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { runBatch } from '../../engine/index.ts';
  import { Notice, SavedScenarios } from '../../components/ui/index.ts';
  import { registerScenarioSchema } from '../../lib/share/index.ts';
  import { resolveInitialScenario } from '../../lib/share/load.ts';
  import { getStore, type RunSummary, type ScenarioStore } from '../../lib/storage/index.ts';
  import { createAutosave, type Autosave } from '../../lib/storage/autosave.ts';
  import { money } from '../../lib/format.ts';
  import { planGrid, planPair } from './configs.ts';
  import { NEGATIVE_EDGE, riskPct } from './copy.ts';
  import { detailFromGrid, type Detail } from './detail.ts';
  import { isNonPositiveEdge } from './expectancy.ts';
  import { buildGrid, type GridResult } from './grid.ts';
  import { FULL_PATHS, SCENARIO_VERSION, isPropScenario, levels, type PropScenario } from './scenario.ts';
  import { defaultScenario } from './templates.ts';
  import RulesPanel from './RulesPanel.svelte';
  import SizingPanel from './SizingPanel.svelte';
  import RealismPanel from './RealismPanel.svelte';
  import EdgePanel from './EdgePanel.svelte';
  import RunBar from './RunBar.svelte';
  import Recommendation from './Recommendation.svelte';
  import NetHeatmap from './NetHeatmap.svelte';
  import CellDetail from './CellDetail.svelte';
  import EvalDetail from './EvalDetail.svelte';
  import FundedDetail from './FundedDetail.svelte';

  registerScenarioSchema<PropScenario>('prop', { version: SCENARIO_VERSION, validate: isPropScenario });

  let s = $state<PropScenario>(defaultScenario());
  let ready = $state(false);
  let loadMessage = $state<string | undefined>();
  let store: ScenarioStore | null = null;
  let autosave: Autosave | null = null;
  let currentId = $state<string | null>(null);
  let saved: SavedScenarios | undefined = $state();

  let grid = $state.raw<GridResult | null>(null);
  /** Settings the grid was run with; details and charts read rules from here, not from the live form. */
  let ran = $state.raw<PropScenario | null>(null);
  let running = $state(false);
  let progress = $state(0);
  let gridCtl: AbortController | null = null;

  let selected = $state<{ i: number; j: number } | null>(null);
  let detail = $state.raw<Detail | null>(null);
  let detailRules = $state.raw<PropScenario | null>(null);
  let pairRunning = $state(false);
  let pairProgress = $state(0);
  let pairCtl: AbortController | null = null;

  let status = $state('');
  let stale = $state(false);

  const snapshot = () => $state.snapshot(s) as PropScenario;
  const negativeEdge = $derived(isNonPositiveEdge(s));
  const pairs = $derived(levels(s.grid.eval).length * levels(s.grid.funded).length);
  const problem = $derived(
    pairs === 0
      ? 'The risk grid is empty. Check that each range ends at or above where it starts.'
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
        tool: 'prop', hash: location.hash, store, defaults: defaultScenario, isValidDraft: isPropScenario,
      });
      if (!alive) return;
      s = init.scenario;
      loadMessage = init.message;
      autosave = createAutosave(store, 'prop');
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
      if (grid || detail) stale = true;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    });
  });

  const isAbort = (e: unknown) => (e as Error)?.name === 'AbortError';

  function summary(g: GridResult): RunSummary {
    const b = g.best;
    return {
      at: new Date().toISOString(),
      metrics: b
        ? { evaluation: riskPct(b.evalRisk), funded: riskPct(b.fundedRisk), net: Math.round(b.net), summary: `${riskPct(b.evalRisk)} / ${riskPct(b.fundedRisk)}, expected net ${money(b.net)}` }
        : { evaluation: null, funded: null, net: Math.round(g.top.net), summary: 'No profitable risk pair' },
    };
  }

  async function optimize() {
    if (problem) return;
    pairCtl?.abort();
    const snap = snapshot();
    const plan = planGrid(snap);
    const ctl = new AbortController();
    gridCtl = ctl;
    running = true;
    progress = 0;
    status = '';
    try {
      const results = await runBatch(plan.configs, (f) => (progress = f), ctl.signal);
      const g = buildGrid(plan, results, snap, snap.seed);
      grid = g;
      ran = snap;
      stale = false;
      const pick = g.best ?? g.top;
      selected = { i: pick.i, j: pick.j };
      detail = detailFromGrid(g, pick.i, pick.j);
      detailRules = snap;
      if (currentId && store) {
        await store.setLastRun(currentId, summary(g));
        await saved?.refresh();
      }
    } catch (e) {
      if (isAbort(e)) status = grid ? 'Cancelled. The grid below is from your previous run.' : 'Cancelled.';
      else status = `The simulation stopped with an error: ${(e as Error).message}`;
    } finally {
      if (gridCtl === ctl) running = false;
    }
  }

  /** Full-size run of one pair; its results replace the detail panel when complete. */
  async function runPair(base: PropScenario, evalRisk: number, fundedRisk: number) {
    pairCtl?.abort();
    const plan = planPair(base, evalRisk, fundedRisk, FULL_PATHS);
    const ctl = new AbortController();
    pairCtl = ctl;
    pairRunning = true;
    pairProgress = 0;
    try {
      const results = await runBatch(plan.configs, (f) => (pairProgress = f), ctl.signal);
      if (pairCtl !== ctl) return;
      const g = buildGrid(plan, results, base, base.seed, 0);
      detail = detailFromGrid(g, 0, 0, 'full');
      detailRules = base;
    } catch (e) {
      if (!isAbort(e)) status = `The simulation stopped with an error: ${(e as Error).message}`;
    } finally {
      if (pairCtl === ctl) pairRunning = false;
    }
  }

  function openCell(i: number, j: number) {
    if (!grid || !ran) return;
    selected = { i, j };
    detail = detailFromGrid(grid, i, j);
    detailRules = ran;
    void runPair(ran, grid.rows[i].risk, grid.cols[j].risk);
  }

  function runManual() {
    if (problem) return;
    selected = null;
    const snap = snapshot();
    void runPair(snap, snap.manual.evalRisk, snap.manual.fundedRisk);
  }
</script>

<div class="prop">
  <aside class="side">
    <div class="panel"><RulesPanel bind:s /></div>
    <div class="panel stack">
      <SizingPanel bind:s />
      <RealismPanel bind:s />
      <EdgePanel bind:s />
    </div>
    <div class="panel">
      <SavedScenarios
        bind:this={saved}
        bind:currentId
        tool="prop"
        getScenario={snapshot}
        isValid={isPropScenario}
        onload={(d) => (s = d as PropScenario)}
        describeRun={(r) => String(r.metrics.summary ?? '')}
      />
    </div>
  </aside>

  <div class="main" data-testid="results">
    <RunBar
      bind:s
      {running}
      {progress}
      {pairRunning}
      {pairProgress}
      {pairs}
      disabled={!ready || !!problem}
      getScenario={snapshot}
      onrun={optimize}
      oncancel={() => gridCtl?.abort()}
      onpair={runManual}
      oncancelPair={() => pairCtl?.abort()}
    />

    {#if loadMessage}<Notice kind="warn" ondismiss={() => (loadMessage = undefined)}><p>{loadMessage}</p></Notice>{/if}
    {#if negativeEdge}<Notice kind="warn"><p>{NEGATIVE_EDGE}</p></Notice>{/if}
    {#if problem}<Notice kind="error"><p>{problem}</p></Notice>{/if}
    {#if status}<Notice kind="info" ondismiss={() => (status = '')}><p>{status}</p></Notice>{/if}
    {#if stale && !running}<Notice kind="info"><p>You changed the settings after this run. Run again to update the results.</p></Notice>{/if}

    {#if grid}
      <section class="block" aria-labelledby="grid-h">
        <h2 id="grid-h" class="visually-hidden">Risk grid</h2>
        <Recommendation {grid} />
        <NetHeatmap {grid} {selected} onselect={openCell} />
      </section>
    {:else if !running && !detail}
      <p class="empty muted">
        Press "Find the best risk" to simulate {pairs} pairs of evaluation and funded risk. Or enter one pair and run it on its own.
      </p>
    {/if}

    {#if detail && detailRules}
      <section class="block" aria-labelledby="cell-h" aria-busy={pairRunning}>
        {#if pairRunning}
          <p class="muted small" role="status">Running {FULL_PATHS.toLocaleString('en-US')} paths for this pair. The detail updates when it finishes.</p>
        {/if}
        <CellDetail {detail} attempts={detailRules.attempts} seed={detailRules.seed} />
        <EvalDetail {detail} phases={detailRules.phases} />
        <FundedDetail {detail} rules={detailRules.funded} />
      </section>
    {/if}
  </div>
</div>

<style>
  .prop { display: grid; grid-template-columns: minmax(290px, 360px) minmax(0, 1fr); gap: var(--sp-5); align-items: start; }
  .side { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); }
  .stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-4); }
  .main { display: grid; gap: var(--sp-5); min-width: 0; }
  .block { display: grid; gap: var(--sp-4); min-width: 0; }
  .empty { margin: var(--sp-4) 0; }
  .small { font-size: var(--fs-0); margin: 0; }
  @media (max-width: 900px) {
    .prop { grid-template-columns: 1fr; }
  }
</style>
