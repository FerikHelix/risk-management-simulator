<script lang="ts">
  import { MAX_LINK_LENGTH, shareUrl } from '../../lib/share/index.ts';
  import type { Tool } from '../../lib/storage/index.ts';

  interface Props {
    tool: Tool;
    getScenario: () => unknown;
  }
  let { tool, getScenario }: Props = $props();

  let url = $state('');
  let status = $state('');
  let field: HTMLInputElement | undefined = $state();

  async function share() {
    const page = location.href.split('#')[0];
    url = await shareUrl(page, tool, getScenario());
    try {
      await navigator.clipboard.writeText(url);
      status = 'Link copied. Anyone who opens it gets these exact settings and seed.';
    } catch {
      status = 'Copy this link:';
      queueMicrotask(() => field?.select());
    }
    if (url.length > MAX_LINK_LENGTH) status += ` The link is ${url.length} characters long, so some apps may cut it off.`;
  }
</script>

<div class="share">
  <button type="button" onclick={share}>Copy share link</button>
  <p class="status" role="status">{status}</p>
  {#if url}
    <label class="visually-hidden" for={`share-${tool}`}>Share link</label>
    <input id={`share-${tool}`} bind:this={field} type="text" readonly value={url} onfocus={(e) => e.currentTarget.select()} />
  {/if}
</div>

<style>
  .share { display: grid; gap: var(--sp-1); }
  button { justify-self: start; font: inherit; font-size: var(--fs-0); background: var(--surface); color: var(--text); border: 1px solid var(--control-border); border-radius: var(--radius); padding: 4px var(--sp-3); cursor: pointer; }
  .status { margin: 0; font-size: var(--fs-0); color: var(--text-2); min-height: 1.2em; }
  input { font: inherit; font-size: var(--fs-0); font-family: var(--mono); color: var(--text-2); background: var(--surface-2); border: 1px solid var(--hairline); border-radius: var(--radius); padding: 2px var(--sp-2); width: 100%; }
</style>
