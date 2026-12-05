<script lang="ts">
  interface Props {
    label: string;
    value: string;
    /** One sentence saying what the number means. */
    explanation: string;
    tone?: 'neutral' | 'good' | 'bad';
  }
  let { label, value, explanation, tone = 'neutral' }: Props = $props();
</script>

<div class="tile">
  <div class="label">{label}</div>
  <div class="value" class:good={tone === 'good'} class:bad={tone === 'bad'}>{value}</div>
  <p class="expl">{explanation}</p>
</div>

<style>
  .tile { background: var(--surface); border: 1px solid var(--hairline); border-radius: var(--radius); padding: var(--sp-3) var(--sp-4); display: grid; gap: 2px; align-content: start; }
  .label { font-size: var(--fs-0); color: var(--text-2); font-weight: 600; }
  .value { font-size: var(--fs-3); font-weight: 650; }
  .value.good { color: var(--good); }
  .value.bad { color: var(--bad); }
  .expl { margin: 0; font-size: var(--fs-0); color: var(--text-2); }
</style>
