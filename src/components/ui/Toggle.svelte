<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    help?: string;
    onchange?: (checked: boolean) => void;
  }
  let { label, checked = $bindable(), help, onchange }: Props = $props();
  const uid = $props.id();
</script>

<div class="toggle">
  <input
    id={`tg-${uid}`}
    type="checkbox"
    role="switch"
    bind:checked
    aria-describedby={help ? `tg-${uid}-help` : undefined}
    onchange={() => onchange?.(checked)}
  />
  <label for={`tg-${uid}`}>{label}</label>
  {#if help}<p id={`tg-${uid}-help`} class="desc">{help}</p>{/if}
</div>

<style>
  .toggle { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: var(--sp-2); }
  input { appearance: none; width: 32px; height: 18px; border-radius: 9px; border: 1px solid var(--control-border); background: var(--surface-2); position: relative; cursor: pointer; margin: 0; }
  input::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--text-2); transition: transform 0.12s; }
  input:checked { background: var(--accent); border-color: var(--accent); }
  input:checked::after { transform: translateX(14px); background: var(--accent-ink); }
  label { font-size: var(--fs-1); cursor: pointer; }
  .desc { grid-column: 2; margin: 0; font-size: var(--fs-0); color: var(--text-2); }
</style>
