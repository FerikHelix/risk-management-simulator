<script lang="ts">
  import { Histogram } from '../../components/ui/index.ts';
  import { pct } from '../../lib/format.ts';
  import type { MethodRun } from './analysis.ts';

  interface Props {
    runs: MethodRun[];
  }
  let { runs }: Props = $props();
  const series = $derived(
    runs.map((r) => ({ id: r.id, label: r.label, slot: r.slot, values: Float64Array.from(r.result.paths, (p) => p.maxDdPct) })),
  );
</script>

<Histogram title="Maximum drawdown per path, by method" xLabel="Maximum drawdown" format={(v) => pct(v, 0)} {series} />
