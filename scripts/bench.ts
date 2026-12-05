// Default-scenario benchmark: 5,000 paths x 250 trades, single thread (the browser splits this across
// up to 4 workers, so this number is an upper bound). Run with `npm run bench`.
import os from 'node:os';
import { simulateRange } from '../src/engine/simulate.ts';
import { computeBands } from '../src/engine/stats.ts';
import { DEFAULT_EDGE, DEFAULT_INSTRUMENT } from '../src/engine/defaults.ts';
import type { SimConfig } from '../src/engine/types.ts';

const cfg: SimConfig = {
  startBalance: 10_000,
  days: 250,
  paths: 5_000,
  seed: 1,
  edge: DEFAULT_EDGE,
  instrument: DEFAULT_INSTRUMENT,
  sizing: { base: { kind: 'pctBalance', pct: 0.01 } },
  ruleset: { id: 'personal', config: { ruinPct: 0.5 } },
};

simulateRange({ ...cfg, paths: 200 }, cfg.edge.winRate, 0, 200); // warm up the JIT

const runs: number[] = [];
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  const out = simulateRange(cfg, cfg.edge.winRate, 0, cfg.paths);
  computeBands(out.equity, cfg.paths, cfg.days + 1);
  runs.push(performance.now() - t0);
}
runs.sort((a, b) => a - b);
const median = runs[2];
console.log(`CPU: ${os.cpus()[0]?.model.trim()} (${os.cpus().length} threads), Node ${process.version}`);
console.log(`Default scenario, single thread: median ${median.toFixed(0)} ms over 5 runs (min ${runs[0].toFixed(0)}, max ${runs[4].toFixed(0)})`);
console.log(median < 2000 ? 'Within the 2 s budget.' : 'Over the 2 s budget.');
process.exitCode = median < 2000 ? 0 : 1;
