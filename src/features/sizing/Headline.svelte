<script lang="ts">
  import { Notice } from '../../components/ui/index.ts';
  import { limitText } from './copy.ts';
  import type { Ranking } from './rank.ts';
  import type { Goal } from './scenario.ts';

  interface Props {
    ranking: Ranking;
    goal: Goal;
  }
  let { ranking, goal }: Props = $props();
</script>

<div class="headline">
  {#if ranking.noneMeets}
    <Notice kind="warn"><p>{ranking.headline}</p></Notice>
  {:else}
    <p class="verdict" data-testid="headline">{ranking.headline}</p>
  {/if}
  <p class="limit">{limitText(goal.depth, goal.maxShare)}</p>
</div>

<style>
  .headline { display: grid; gap: var(--sp-1); }
  .verdict { font-size: var(--fs-3); font-weight: 650; line-height: 1.3; margin: 0; max-width: 60ch; }
  .limit { margin: 0; font-size: var(--fs-0); color: var(--text-2); }
</style>
