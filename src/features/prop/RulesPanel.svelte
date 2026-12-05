<script lang="ts">
  import { NumberField, Notice, Select, Toggle } from '../../components/ui/index.ts';
  import LimitFields from './LimitFields.svelte';
  import { switchKind, type PropScenario } from './scenario.ts';
  import { TEMPLATES, applyTemplate, fundedWarnings, matchTemplate, type TemplateId } from './templates.ts';

  interface Props {
    s: PropScenario;
  }
  let { s = $bindable() }: Props = $props();

  const uid = $props.id();
  let tab = $state(0);
  const tabs = $derived([...s.phases.map((_, k) => `Phase ${k + 1}`), 'Funded']);
  const fundedTab = $derived(tabs.length - 1);
  let tabEls: HTMLButtonElement[] = $state([]);

  function onTabKey(e: KeyboardEvent) {
    const n = tabs.length;
    const next = e.key === 'ArrowRight' ? (tab + 1) % n : e.key === 'ArrowLeft' ? (tab - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    tab = next;
    tabEls[next]?.focus();
  }

  function setPhases(n: string) {
    if (n === '2' && s.phases.length === 1) {
      const second = structuredClone($state.snapshot(s.phases[0]));
      second.target = { kind: 'pct', value: 0.05 };
      s.phases = [s.phases[0], second];
    } else if (n === '1' && s.phases.length === 2) {
      s.phases = [s.phases[0]];
      if (tab > 1) tab = 1;
    }
  }

  const templateOptions = [...TEMPLATES.map((t) => ({ value: t.id as string, label: t.label })), { value: 'custom', label: 'Custom' }];
  const warnings = $derived(fundedWarnings(s));

  // the picker shows the template the rules still match, or Custom once edited
  const shown = $derived(matchTemplate(s));
  function pick(id: string) {
    if (id === 'custom') return;
    s = applyTemplate($state.snapshot(s) as PropScenario, id as TemplateId);
    tab = 0;
  }
</script>

<div class="rules">
  <Select label="Rules template" value={shown} options={templateOptions} onchange={pick}
    help="Examples to edit, not any firm's current rules." />
  <Select label="Evaluation phases" value={String(s.phases.length)}
    options={[{ value: '1', label: '1 phase' }, { value: '2', label: '2 phases' }]} onchange={setPhases} />

  <div class="tabs" role="tablist" aria-label="Rules for each stage">
    {#each tabs as name, k (name)}
      <button
        type="button"
        role="tab"
        id={`${uid}-tab-${k}`}
        aria-selected={tab === k}
        aria-controls={`${uid}-panel`}
        tabindex={tab === k ? 0 : -1}
        bind:this={tabEls[k]}
        onclick={() => (tab = k)}
        onkeydown={onTabKey}>{name}</button>
    {/each}
  </div>

  <div class="panel-body" role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`}>
    {#if tab < fundedTab && s.phases[tab]}
      {@const p = s.phases[tab]}
      <div class="pair">
        <Select label="Profit target as" value={p.target.kind}
          options={[{ value: 'pct', label: '% of account' }, { value: 'amount', label: 'Amount' }]}
          onchange={(k) => switchKind(p.target, k, p.size)} />
        {#if p.target.kind === 'pct'}
          <NumberField label="Profit target" bind:value={p.target.value} unit="%" scale={100} min={0.1} max={200} step={0.5} />
        {:else}
          <NumberField label="Profit target" bind:value={p.target.value} unit="USD" min={1} step={500} />
        {/if}
      </div>
      <Toggle label="Time limit" checked={p.timeLimit !== null} onchange={(on) => (p.timeLimit = on ? 30 : null)}
        help="Without one, the simulation stops a phase after 120 trading days." />
      {#if p.timeLimit !== null}
        <NumberField label="Trading days allowed" bind:value={p.timeLimit} unit="days" min={1} max={1000} step={5}
          onchange={(v) => (p.timeLimit = Math.max(1, Math.round(v)))} />
      {/if}
      <LimitFields bind:r={s.phases[tab]} />
    {:else}
      <div class="pair">
        <NumberField label="Profit split" bind:value={s.funded.split} unit="% to you" scale={100} min={0} max={100} step={5} />
        <NumberField label="Payout every" bind:value={s.funded.payoutEvery} unit="trading days" min={1} max={1000} step={1}
          onchange={(v) => (s.funded.payoutEvery = Math.max(1, Math.round(v)))} />
      </div>
      <div class="pair">
        <NumberField label="Minimum payout" bind:value={s.funded.minPayout} unit="USD" min={0} step={50} />
        <NumberField label="Withdrawal buffer" bind:value={s.funded.buffer} unit="USD" min={0} step={500}
          help="Profit that must stay in the account." />
      </div>
      <Toggle label="Lock the breach level after the first payout" bind:checked={s.funded.lockAfterPayout} />
      <NumberField label="Funded horizon" bind:value={s.funded.horizon} unit="trading days" min={10} max={2000} step={10}
        onchange={(v) => (s.funded.horizon = Math.max(10, Math.round(v)))} />
      <LimitFields bind:r={s.funded} />
      {#each warnings as w (w)}<Notice kind="warn"><p>{w}</p></Notice>{/each}
    {/if}
  </div>

  <fieldset>
    <legend>Fees and attempts</legend>
    <div class="pair">
      <NumberField label="Evaluation fee" bind:value={s.fee} unit="USD" min={0} step={50} />
      <NumberField label="Attempts" bind:value={s.attempts} min={1} max={20} step={1} onchange={(v) => (s.attempts = Math.max(1, Math.round(v)))}
        help="Evaluations you would buy at most." />
    </div>
    <Toggle label="Fee refunded with the first payout" bind:checked={s.refund} />
  </fieldset>
</div>

<style>
  .rules { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); }
  .rules :global(input[type='text']), .rules :global(select) { width: 100%; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); align-items: start; }
  .tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--hairline); margin-top: var(--sp-2); }
  .tabs button { font: inherit; font-weight: 600; font-size: var(--fs-0); background: none; border: 0; border-bottom: 2px solid transparent; color: var(--text-2); padding: var(--sp-2) var(--sp-3); cursor: pointer; margin-bottom: -1px; }
  .tabs button[aria-selected='true'] { color: var(--text); border-bottom-color: var(--accent); }
  .panel-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); }
  fieldset { border: 0; padding: 0; margin: var(--sp-2) 0 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); min-width: 0; }
  legend { font-weight: 650; padding: 0; margin-bottom: var(--sp-2); }
</style>
