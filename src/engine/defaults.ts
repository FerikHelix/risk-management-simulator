import type { EdgeConfig, InstrumentConfig } from './types.ts';

export const DEFAULT_EDGE: EdgeConfig = {
  winRate: 0.5,
  breakevenRate: 0,
  avgWinR: 1.5,
  lossR: 1,
  stopPoints: { min: 20, max: 20 },
  tradesPerDay: 1,
};

export const DEFAULT_INSTRUMENT: InstrumentConfig = {
  kind: 'forex',
  valuePerPointPerLot: 10,
  lotStep: 0.01,
  minLot: 0.01,
  commissionPerLot: 0,
  spreadSlippagePoints: 0,
  minLotPolicy: 'useMin',
};

/** Fills any missing edge field with its default. */
export function withEdgeDefaults(edge: Partial<EdgeConfig> | undefined): EdgeConfig {
  return {
    ...DEFAULT_EDGE,
    ...edge,
    stopPoints: { ...DEFAULT_EDGE.stopPoints, ...edge?.stopPoints },
  };
}

export function withInstrumentDefaults(inst: Partial<InstrumentConfig> | undefined): InstrumentConfig {
  return { ...DEFAULT_INSTRUMENT, ...inst };
}
