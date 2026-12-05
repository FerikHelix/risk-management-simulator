<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    kind?: 'info' | 'warn' | 'error';
    children: Snippet;
    ondismiss?: () => void;
  }
  let { kind = 'info', children, ondismiss }: Props = $props();
</script>

<div class="notice {kind}" role={kind === 'error' ? 'alert' : 'status'}>
  <span class="tag">{kind === 'info' ? 'Note' : kind === 'warn' ? 'Warning' : 'Error'}</span>
  <div class="body">{@render children()}</div>
  {#if ondismiss}
    <button type="button" onclick={ondismiss} aria-label="Dismiss">Dismiss</button>
  {/if}
</div>

<style>
  .notice { display: flex; gap: var(--sp-3); align-items: baseline; padding: var(--sp-2) var(--sp-3); border-radius: var(--radius); border: 1px solid var(--hairline); background: var(--surface); }
  .notice.warn { background: var(--warn-bg); border-color: var(--warn); }
  .notice.error { background: var(--bad-bg); border-color: var(--bad); }
  .tag { font-size: var(--fs-0); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-2); }
  .warn .tag { color: var(--warn); }
  .error .tag { color: var(--bad); }
  .body { flex: 1; }
  .body :global(p:last-child) { margin-bottom: 0; }
  button { font: inherit; font-size: var(--fs-0); background: none; border: 0; color: var(--accent); cursor: pointer; text-decoration: underline; }
</style>
