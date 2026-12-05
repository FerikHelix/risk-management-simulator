<script lang="ts">
  import { onMount } from 'svelte';
  import { runBatch, runSimulation, DEFAULT_EDGE, DEFAULT_INSTRUMENT } from '../../engine/index.ts';
  import { configureRuntime } from '../../engine/runtime.ts';

  onMount(() => {
    (window as any).__rms = { runSimulation, runBatch, configureRuntime, DEFAULT_EDGE, DEFAULT_INSTRUMENT };
    document.body.dataset.ready = 'true';
  });
</script>

<h1>Engine harness</h1>
<p>Exposes the engine on <code>window.__rms</code> for browser tests.</p>
