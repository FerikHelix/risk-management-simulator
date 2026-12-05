import type { Cell, ColStats, GridResult, RowStats } from './grid.ts';

/** What the detail panel shows: one risk pair, from the grid run or from a full single run. */
export interface Detail {
  source: 'grid' | 'full';
  paths: number;
  row: RowStats;
  col: ColStats;
  cell: Cell;
}

export function detailFromGrid(g: GridResult, i: number, j: number, source: Detail['source'] = 'grid'): Detail {
  return { source, paths: g.paths, row: g.rows[i], col: g.cols[j], cell: g.cells[i][j] };
}
