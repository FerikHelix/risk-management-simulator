<script lang="ts">
  interface Props {
    running: boolean;
    /** 0..1 */
    progress: number;
    label?: string;
    disabled?: boolean;
    onrun: () => void;
    oncancel: () => void;
  }
  let { running, progress, label = 'Run', disabled = false, onrun, oncancel }: Props = $props();
  const pct = $derived(Math.round(progress * 100));
</script>

<div class="run">
  {#if running}
    <button type="button" class="secondary" onclick={oncancel}>Cancel</button>
    <div class="bar" role="progressbar" aria-label="Simulation progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div class="fill" style:width={`${pct}%`}></div>
    </div>
    <span class="pct num" aria-hidden="true">{pct}%</span>
  {:else}
    <button type="button" class="primary" {disabled} onclick={onrun}>{label}</button>
  {/if}
</div>

<style>
  .run { display: flex; align-items: center; gap: var(--sp-3); min-height: 36px; }
  button { font: inherit; font-weight: 600; border-radius: var(--radius); padding: 6px var(--sp-4); cursor: pointer; border: 1px solid transparent; }
  .primary { background: var(--accent); color: var(--accent-ink); }
  .primary:disabled { opacity: 0.5; cursor: not-allowed; }
  .secondary { background: var(--surface); color: var(--text); border-color: var(--control-border); }
  .bar { flex: 1; max-width: 240px; height: 6px; background: var(--surface-2); border-radius: 3px; overflow: hidden; }
  .fill { height: 100%; background: var(--accent); }
  .pct { font-size: var(--fs-0); color: var(--text-2); min-width: 4ch; }
</style>
