<script lang="ts">
  import { onMount } from 'svelte';
  import {
    getStore, isUnreadable, type ListedRecord, type RunSummary, type SavedScenario, type ScenarioStore, type Tool,
  } from '../../lib/storage/index.ts';
  import Notice from './Notice.svelte';

  interface Props {
    tool: Tool;
    /** Returns the scenario to save, as plain data. */
    getScenario: () => unknown;
    /** Validates stored data before it is loaded into the tool. */
    isValid: (data: unknown) => boolean;
    onload: (scenario: unknown, record: SavedScenario) => void;
    /** Id of the saved scenario currently loaded, so the tool can attach run summaries to it. */
    currentId?: string | null;
    describeRun?: (run: RunSummary) => string;
  }
  let { tool, getScenario, isValid, onload, currentId = $bindable(null), describeRun }: Props = $props();

  let store: ScenarioStore | null = $state(null);
  let records = $state<ListedRecord[]>([]);
  let name = $state('');
  let renaming = $state<string | null>(null);
  let renameText = $state('');
  let confirmDelete = $state<string | null>(null);
  let status = $state('');

  const dateFmt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  export async function refresh() {
    if (store) records = await store.list(tool);
  }

  onMount(async () => {
    store = await getStore();
    await refresh();
  });

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!store || !name.trim()) return;
    const rec = await store.save(tool, name.trim(), getScenario());
    currentId = rec.id;
    status = `Saved "${rec.name}".`;
    name = '';
    await refresh();
  }

  async function overwrite(rec: SavedScenario) {
    if (!store) return;
    await store.update(rec.id, getScenario());
    currentId = rec.id;
    status = `Updated "${rec.name}" with the current settings.`;
    await refresh();
  }

  function load(rec: SavedScenario) {
    if (!isValid(rec.scenario)) {
      status = `"${rec.name}" has settings this version cannot use.`;
      return;
    }
    currentId = rec.id;
    onload(structuredClone(rec.scenario), rec);
    status = `Loaded "${rec.name}".`;
  }

  async function commitRename(id: string) {
    if (!store || !renameText.trim()) return;
    await store.rename(id, renameText.trim());
    renaming = null;
    await refresh();
  }

  async function remove(id: string) {
    if (!store) return;
    await store.remove(id);
    if (currentId === id) currentId = null;
    confirmDelete = null;
    status = 'Deleted.';
    await refresh();
  }

  const defaultDescribe = (run: RunSummary) =>
    Object.entries(run.metrics).map(([k, v]) => `${k}: ${v}`).join(', ');
</script>

<section class="saved" aria-labelledby={`saved-${tool}`}>
  <h3 id={`saved-${tool}`}>Saved scenarios</h3>
  {#if store && !store.persistent}
    <Notice kind="warn"><p>This browser is not allowing site storage, so saves last only until you close this tab.</p></Notice>
  {/if}
  <form onsubmit={save}>
    <label for={`save-name-${tool}`} class="visually-hidden">Scenario name</label>
    <input id={`save-name-${tool}`} type="text" placeholder="Name this scenario" bind:value={name} maxlength="80" />
    <button type="submit" disabled={!name.trim() || !store}>Save</button>
  </form>
  <p class="status" role="status">{status}</p>
  {#if records.length === 0}
    <p class="muted empty">Nothing saved yet.</p>
  {:else}
    <ul>
      {#each records as r (r.id)}
        <li class:current={!isUnreadable(r) && r.id === currentId}>
          {#if isUnreadable(r)}
            <div class="row">
              <span class="name">Unreadable scenario</span>
              <span class="muted small">{r.reason}</span>
              <button type="button" onclick={() => remove(r.id)}>Delete</button>
            </div>
          {:else if renaming === r.id}
            <form class="row" onsubmit={(e) => { e.preventDefault(); void commitRename(r.id); }}>
              <label for={`rn-${r.id}`} class="visually-hidden">New name</label>
              <input id={`rn-${r.id}`} type="text" bind:value={renameText} maxlength="80" />
              <button type="submit">Rename</button>
              <button type="button" onclick={() => (renaming = null)}>Cancel</button>
            </form>
          {:else}
            <div class="row">
              <span class="name">{r.name}</span>
              <button type="button" onclick={() => load(r)}>Load</button>
              <button type="button" onclick={() => overwrite(r)}>Update</button>
              <button type="button" onclick={() => { renaming = r.id; renameText = r.name; }}>Rename</button>
              {#if confirmDelete === r.id}
                <button type="button" class="danger" onclick={() => remove(r.id)}>Confirm delete</button>
                <button type="button" onclick={() => (confirmDelete = null)}>Keep</button>
              {:else}
                <button type="button" onclick={() => (confirmDelete = r.id)}>Delete</button>
              {/if}
            </div>
            {#if r.lastRun}
              <p class="run small muted">
                Last run {dateFmt.format(new Date(r.lastRun.at))}: {(describeRun ?? defaultDescribe)(r.lastRun)}
              </p>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .saved { display: grid; gap: var(--sp-2); }
  h3 { margin: 0; font-size: var(--fs-1); }
  form { display: flex; gap: var(--sp-2); }
  input { flex: 1; min-width: 0; font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--control-border); border-radius: var(--radius); padding: 4px var(--sp-2); }
  button { font: inherit; font-size: var(--fs-0); background: var(--surface); color: var(--text); border: 1px solid var(--control-border); border-radius: var(--radius); padding: 2px var(--sp-2); cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  button.danger { border-color: var(--bad); color: var(--bad); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
  li { border: 1px solid var(--hairline); border-radius: var(--radius); padding: var(--sp-2); }
  li.current { border-color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-1); }
  .name { flex: 1; font-weight: 600; min-width: 8ch; }
  .small { font-size: var(--fs-0); }
  .run { margin: var(--sp-1) 0 0; }
  .status { margin: 0; min-height: 1.2em; font-size: var(--fs-0); color: var(--text-2); }
  .empty { margin: 0; font-size: var(--fs-0); }
</style>
