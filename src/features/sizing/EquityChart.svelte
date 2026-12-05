<script lang="ts">
  import { FanChart } from '../../components/ui/index.ts';
  import type { MethodRun } from './analysis.ts';

  interface Props {
    runs: MethodRun[];
    selectedId: string | null;
    ruinLevel: number;
    onselect: (id: string) => void;
  }
  let { runs, selectedId, ruinLevel, onselect }: Props = $props();
  const series = $derived(runs.map((r) => ({ id: r.id, label: r.label, slot: r.slot, bands: r.result.bands })));
</script>

<FanChart
  title="Balance over time, by method"
  {series}
  {selectedId}
  {onselect}
  refLines={ruinLevel > 0 ? [{ value: ruinLevel, label: 'Ruin level' }] : []}
/>
