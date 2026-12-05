<script lang="ts">
  import { DataTable } from '../../components/ui/index.ts';
  import { count, money, pct } from '../../lib/format.ts';
  import { pctTrim } from './copy.ts';
  import type { Ranking } from './rank.ts';

  interface Props {
    ranking: Ranking;
    depth: number;
  }
  let { ranking, depth }: Props = $props();

  type Row = {
    method: string;
    rank: number | null;
    medianEnd: number;
    p5End: number;
    medianMaxDd: number;
    share: number;
    ruin: number;
    streak: string;
    streakP95: number;
    risk: string;
    riskMax: number;
    over: number;
    skipped: number;
    status: string;
  };

  const rows = $derived<Row[]>(
    ranking.rows.map(({ metrics: m, position, mark }) => ({
      method: m.label,
      rank: position,
      medianEnd: m.medianEnd,
      p5End: m.p5End,
      medianMaxDd: m.medianMaxDd,
      share: m.shareReachingDepth,
      ruin: m.ruinShare,
      streak: `${Math.round(m.streakMedian)} / ${Math.round(m.streakP95)}`,
      streakP95: m.streakP95,
      risk: `${pct(m.realizedRisk.min, 2)} to ${pct(m.realizedRisk.max, 2)}`,
      riskMax: m.realizedRisk.max - m.realizedRisk.min,
      over: m.overRiskTrades,
      skipped: m.skippedTrades,
      status: mark ?? 'Meets limit',
    })),
  );

  const columns = $derived([
    { key: 'method' as const, label: 'Method', sortable: true },
    { key: 'rank' as const, label: 'Rank', sortable: true, format: (v: unknown) => (v === null ? '–' : String(v)), sortValue: (r: Row) => r.rank ?? 99 },
    { key: 'medianEnd' as const, label: 'Median ending balance', sortable: true, format: (v: unknown) => money(v as number) },
    { key: 'p5End' as const, label: '5th percentile ending', sortable: true, format: (v: unknown) => money(v as number) },
    { key: 'medianMaxDd' as const, label: 'Median max drawdown', sortable: true, format: (v: unknown) => pct(v as number) },
    { key: 'share' as const, label: `Paths reaching ${pctTrim(depth)}`, sortable: true, format: (v: unknown) => pct(v as number) },
    { key: 'ruin' as const, label: 'Chance of ruin', sortable: true, format: (v: unknown) => pct(v as number) },
    { key: 'streak' as const, label: 'Losing streak, median / 95th', sortable: true, sortValue: (r: Row) => r.streakP95 },
    { key: 'risk' as const, label: 'Realized risk range', sortable: true, sortValue: (r: Row) => r.riskMax },
    { key: 'over' as const, label: 'Over-risk trades', sortable: true, format: (v: unknown) => count(v as number) },
    { key: 'skipped' as const, label: 'Skipped trades', sortable: true, format: (v: unknown) => count(v as number) },
    { key: 'status' as const, label: 'Drawdown limit', sortable: true, sortValue: (r: Row) => r.share },
  ]);
</script>

<DataTable caption="Methods ranked by median ending balance among those meeting your drawdown limit" {columns} {rows} />
