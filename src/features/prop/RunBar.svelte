<script lang="ts">
  import { NumberField, RunButton, ShareButton } from '../../components/ui/index.ts';
  import type { PropScenario } from './scenario.ts';

  interface Props {
    s: PropScenario;
    running: boolean;
    progress: number;
    pairRunning: boolean;
    pairProgress: number;
    disabled: boolean;
    pairs: number;
    getScenario: () => unknown;
    onrun: () => void;
    oncancel: () => void;
    onpair: () => void;
    oncancelPair: () => void;
  }
  let {
    s = $bindable(), running, progress, pairRunning, pairProgress, disabled, pairs, getScenario, onrun, oncancel, onpair, oncancelPair,
  }: Props = $props();
</script>

<div class="runbar panel">
  <div class="row">
    <RunButton label="Find the best risk" {running} {progress} disabled={disabled || pairRunning} {onrun} {oncancel} />
    <span class="muted small">{pairs} risk pairs, {s.paths.toLocaleString('en-US')} paths per level</span>
    <ShareButton tool="prop" {getScenario} />
  </div>
  <div class="row manual">
    <NumberField label="Evaluation risk" bind:value={s.manual.evalRisk} unit="%" scale={100} min={0.01} max={10} step={0.25} />
    <NumberField label="Funded risk" bind:value={s.manual.fundedRisk} unit="%" scale={100} min={0.01} max={10} step={0.25} />
    <RunButton label="Run this pair" running={pairRunning} progress={pairProgress} disabled={disabled || running} onrun={onpair} oncancel={oncancelPair} />
  </div>
</div>

<style>
  .runbar { display: grid; gap: var(--sp-3); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-3) var(--sp-4); }
  .manual { align-items: end; }
  .manual :global(.field) { width: 170px; }
  .manual :global(input[type='text']) { width: 100%; }
  .small { font-size: var(--fs-0); }
</style>
