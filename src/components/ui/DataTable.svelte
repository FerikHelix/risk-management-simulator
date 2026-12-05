<script lang="ts" generics="R extends Record<string, unknown>">
  export interface Column<Row> {
    key: keyof Row & string;
    label: string;
    format?: (v: unknown, row: Row) => string;
    sortable?: boolean;
    /** Value used for sorting when it differs from the displayed one. */
    sortValue?: (row: Row) => number | string;
  }
  interface Props {
    columns: Column<R>[];
    rows: R[];
    caption: string;
    /** Hide the caption visually (still read by screen readers). */
    hideCaption?: boolean;
  }
  let { columns, rows, caption, hideCaption = false }: Props = $props();

  let sortKey = $state<string | null>(null);
  let sortDir = $state<1 | -1>(1);

  const sorted = $derived.by(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey)!;
    const val = (r: R) => (col.sortValue ? col.sortValue(r) : (r[col.key] as number | string));
    return [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sortDir;
    });
  });

  function sortBy(key: string) {
    if (sortKey === key) sortDir = sortDir === 1 ? -1 : 1;
    else {
      sortKey = key;
      sortDir = 1;
    }
  }
  const cell = (c: Column<R>, r: R) => (c.format ? c.format(r[c.key], r) : String(r[c.key] ?? ''));
</script>

<div class="wrap">
  <table>
    <caption class:visually-hidden={hideCaption}>{caption}</caption>
    <thead>
      <tr>
        {#each columns as c (c.key)}
          <th scope="col" aria-sort={sortKey === c.key ? (sortDir === 1 ? 'ascending' : 'descending') : undefined}>
            {#if c.sortable}
              <button type="button" onclick={() => sortBy(c.key)}>
                {c.label}<span aria-hidden="true">{sortKey === c.key ? (sortDir === 1 ? ' ▲' : ' ▼') : ''}</span>
              </button>
            {:else}
              {c.label}
            {/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each sorted as r, i (i)}
        <tr>
          {#each columns as c, j (c.key)}
            {#if j === 0}<th scope="row">{cell(c, r)}</th>{:else}<td>{cell(c, r)}</td>{/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .wrap { overflow-x: auto; }
  caption { text-align: left; font-weight: 600; padding-bottom: var(--sp-2); }
  tbody th { font-weight: 500; color: var(--text); font-size: var(--fs-1); }
  th button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; font-weight: 600; }
  th button:hover { color: var(--text); }
</style>
