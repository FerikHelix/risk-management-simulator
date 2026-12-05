<script lang="ts">
  import { untrack } from 'svelte';
  /**
   * Number input with a visible unit. `scale` converts between the stored value and what the user
   * types: scale 100 shows 0.01 as "1" with unit "%".
   */
  interface Props {
    label: string;
    value: number;
    unit?: string;
    min?: number;
    max?: number;
    step?: number;
    scale?: number;
    help?: string;
    id?: string;
    onchange?: (value: number) => void;
  }
  let { label, value = $bindable(), unit, min, max, step = 1, scale = 1, help, id, onchange }: Props = $props();

  const uid = $props.id();
  const inputId = $derived(id ?? `nf-${uid}`);
  const round = (x: number) => Number(x.toPrecision(10));
  let text = $state('');
  let error = $state<string | null>(null);

  $effect(() => {
    const shown = round(value * scale);
    untrack(() => {
      if (Number(text) !== shown || text === '') text = String(shown);
    });
  });

  function commit(raw: string) {
    text = raw;
    const n = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(n)) {
      error = 'Enter a number.';
      return;
    }
    if (min !== undefined && n < min) {
      error = `Use ${min}${unit ?? ''} or more.`;
      return;
    }
    if (max !== undefined && n > max) {
      error = `Use ${max}${unit ?? ''} or less.`;
      return;
    }
    error = null;
    value = round(n / scale);
    onchange?.(value);
  }
</script>

<div class="field">
  <label for={inputId}>{label}</label>
  <div class="control" class:invalid={error}>
    <input
      id={inputId}
      type="text"
      inputmode="decimal"
      value={text}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error || help ? `${inputId}-desc` : undefined}
      data-step={step}
      oninput={(e) => commit(e.currentTarget.value)}
      onkeydown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const cur = Number(text) || 0;
        let next = round(cur + (e.key === 'ArrowUp' ? step : -step));
        if (min !== undefined) next = Math.max(min, next);
        if (max !== undefined) next = Math.min(max, next);
        commit(String(next));
      }}
    />
    {#if unit}<span class="unit" aria-hidden="true">{unit}</span>{/if}
  </div>
  {#if error || help}
    <p id={`${inputId}-desc`} class:err={error} class="desc">{error ?? help}</p>
  {/if}
</div>

<style>
  .field { display: grid; gap: 2px; }
  label { font-size: var(--fs-0); font-weight: 600; }
  .control { display: flex; align-items: center; border: 1px solid var(--control-border); border-radius: var(--radius); background: var(--surface); }
  .control:focus-within { outline: 2px solid var(--focus); outline-offset: 1px; }
  .control.invalid { border-color: var(--bad); }
  input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--text); font: inherit; font-variant-numeric: tabular-nums; padding: 6px var(--sp-2); }
  input:focus { outline: none; }
  .unit { padding-right: var(--sp-2); color: var(--text-2); font-size: var(--fs-0); }
  .desc { margin: 0; font-size: var(--fs-0); color: var(--text-2); }
  .desc.err { color: var(--bad); }
</style>
