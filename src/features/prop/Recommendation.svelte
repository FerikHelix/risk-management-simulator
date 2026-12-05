<script lang="ts">
  import { Notice } from '../../components/ui/index.ts';
  import { noProfitableLevel, recommendation } from './copy.ts';
  import type { GridResult } from './grid.ts';

  interface Props {
    grid: GridResult;
  }
  let { grid }: Props = $props();
</script>

{#if grid.best}
  <p class="verdict" data-testid="recommendation">
    {recommendation(grid.best.evalRisk, grid.best.fundedRisk, grid.best.net, grid.best.funded, grid.money.attempts)}
  </p>
{:else}
  <Notice kind="warn"><p data-testid="recommendation">{noProfitableLevel(grid.top.net)}</p></Notice>
{/if}

<style>
  .verdict { font-size: var(--fs-3); font-weight: 650; line-height: 1.3; margin: 0; max-width: 62ch; }
</style>
