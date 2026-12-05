<script lang="ts">
  import { RunButton, ShareButton, Toggle } from '../../components/ui/index.ts';

  interface Props {
    stress: boolean;
    running: boolean;
    progress: number;
    sweeping: boolean;
    sweepProgress: number;
    disabled: boolean;
    getScenario: () => unknown;
    onrun: () => void;
    oncancel: () => void;
    onsweep: () => void;
    oncancelSweep: () => void;
  }
  let {
    stress = $bindable(), running, progress, sweeping, sweepProgress, disabled, getScenario, onrun, oncancel, onsweep, oncancelSweep,
  }: Props = $props();
</script>

<div class="runbar panel">
  <div class="row">
    <RunButton {running} {progress} disabled={disabled || sweeping} {onrun} {oncancel} />
    <Toggle label="Stress test" bind:checked={stress} help="Also rank at win rate −5 and +5 points." />
  </div>
  <div class="row">
    <RunButton
      label="Find highest safe risk"
      running={sweeping}
      progress={sweepProgress}
      disabled={disabled || running}
      onrun={onsweep}
      oncancel={oncancelSweep}
    />
    <ShareButton tool="sizing" {getScenario} />
  </div>
</div>

<style>
  .runbar { display: grid; gap: var(--sp-3); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-3) var(--sp-5); }
</style>
