<script lang="ts">
  import { NumberField, Select, Toggle } from '../../components/ui/index.ts';
  import { switchKind, type LimitRules } from './scenario.ts';

  /** Fields shared by evaluation phases and the funded stage. */
  interface Props {
    r: LimitRules;
  }
  let { r = $bindable() }: Props = $props();

  type StyleKey = 'static' | 'eod' | 'intraday' | 'eod-lock' | 'intraday-lock';
  const styleOptions: { value: StyleKey; label: string }[] = [
    { value: 'static', label: 'Static' },
    { value: 'eod', label: 'Trailing, end of day' },
    { value: 'intraday', label: 'Trailing, intraday' },
    { value: 'eod-lock', label: 'Trailing end of day, locks at start' },
    { value: 'intraday-lock', label: 'Trailing intraday, locks at start' },
  ];
  const styleKey = $derived<StyleKey>(
    r.maxLoss.style === 'static' ? 'static' : (`${r.maxLoss.style}${r.maxLoss.lockAtStart ? '-lock' : ''}` as StyleKey),
  );
  function setStyle(k: StyleKey) {
    const [style, lock] = k.split('-') as ['static' | 'eod' | 'intraday', string | undefined];
    r.maxLoss.style = style;
    r.maxLoss.lockAtStart = lock === 'lock';
  }

  const kindOptions = [
    { value: 'pct' as const, label: '% of account' },
    { value: 'amount' as const, label: 'Amount' },
  ];
</script>

<NumberField label="Account size" bind:value={r.size} unit="USD" min={1000} step={5000} />

<div class="pair">
  <Select label="Maximum loss as" value={r.maxLoss.kind} options={kindOptions}
    onchange={(k) => switchKind(r.maxLoss, k, r.size)} />
  {#if r.maxLoss.kind === 'pct'}
    <NumberField label="Maximum loss" bind:value={r.maxLoss.value} unit="%" scale={100} min={0.1} max={100} step={0.5} />
  {:else}
    <NumberField label="Maximum loss" bind:value={r.maxLoss.value} unit="USD" min={1} step={500} />
  {/if}
</div>
<Select label="Drawdown style" value={styleKey} options={styleOptions} onchange={setStyle} />

<Toggle label="Daily loss limit" bind:checked={r.daily.enabled} />
{#if r.daily.enabled}
  <div class="pair">
    <NumberField label="Daily loss" bind:value={r.daily.pct} unit="%" scale={100} min={0.1} max={100} step={0.5} />
    <Select label="Daily loss of" bind:value={r.daily.basis}
      options={[{ value: 'initial', label: 'Initial balance' }, { value: 'dayStart', label: "Day's starting balance" }]} />
  </div>
{/if}
<Select label="Limits measured on" bind:value={r.measure}
  options={[{ value: 'equity', label: 'Equity, open trades count' }, { value: 'balance', label: 'Closed balance' }]} />

<NumberField label="Minimum trading days" bind:value={r.minDays} unit="days" min={0} max={1000} step={1}
  onchange={(v) => (r.minDays = Math.max(0, Math.round(v)))} />

<Toggle label="Consistency rule" bind:checked={r.consistency.enabled}
  help="The best day may be at most this share of total profit." />
{#if r.consistency.enabled}
  <NumberField label="Largest day at most" bind:value={r.consistency.maxShare} unit="% of profit" scale={100} min={1} max={100} step={5} />
{/if}

<style>
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); align-items: start; }
</style>
