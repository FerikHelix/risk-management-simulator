<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    value: T;
    options: { value: T; label: string }[];
    help?: string;
    onchange?: (value: T) => void;
  }
  let { label, value = $bindable(), options, help, onchange }: Props = $props();
  const uid = $props.id();
</script>

<div class="field">
  <label for={`sel-${uid}`}>{label}</label>
  <select
    id={`sel-${uid}`}
    bind:value
    aria-describedby={help ? `sel-${uid}-help` : undefined}
    onchange={() => onchange?.(value)}
  >
    {#each options as o (o.value)}
      <option value={o.value}>{o.label}</option>
    {/each}
  </select>
  {#if help}<p id={`sel-${uid}-help`} class="desc">{help}</p>{/if}
</div>

<style>
  .field { display: grid; gap: 2px; }
  label { font-size: var(--fs-0); font-weight: 600; }
  select { font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--control-border); border-radius: var(--radius); padding: 6px var(--sp-2); }
  .desc { margin: 0; font-size: var(--fs-0); color: var(--text-2); }
</style>
