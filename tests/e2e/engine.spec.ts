import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('dev-engine/');
  await page.waitForSelector('body[data-ready="true"]');
});

const cfg = `({ startBalance: 10000, days: 250, paths: 5000, seed: 11, edge: r.DEFAULT_EDGE, instrument: r.DEFAULT_INSTRUMENT,
  sizing: { base: { kind: 'pctBalance', pct: 0.01 } }, ruleset: { id: 'personal', config: { ruinPct: 0.5 } } })`;

test('1 worker and 4 workers give identical per-path results', async ({ page }) => {
  const same = await page.evaluate(async (cfgSrc) => {
    const r = (window as any).__rms;
    const config = new Function('r', `return ${cfgSrc}`)(r);
    const digest = (res: any) => JSON.stringify(res.paths.map((p: any) => [p.finalBalance, p.maxDdPct, p.events.length])) + Array.from(res.bands.p50).join();
    r.configureRuntime({ workers: 1 });
    const one = digest(await r.runSimulation(config));
    r.configureRuntime({ workers: 4 });
    const four = digest(await r.runSimulation(config));
    return one === four && one.length > 1000;
  }, cfg);
  expect(same).toBe(true);
});

test('the default run finishes in under 2 seconds with progress updates', async ({ page }) => {
  const out = await page.evaluate(async (cfgSrc) => {
    const r = (window as any).__rms;
    const config = new Function('r', `return ${cfgSrc}`)(r);
    r.configureRuntime({ workers: Math.min(4, Math.max(1, navigator.hardwareConcurrency - 1)) });
    await r.runSimulation({ ...config, paths: 200 }); // start the workers
    const ticks: number[] = [];
    const t0 = performance.now();
    await r.runSimulation(config, () => ticks.push(performance.now()));
    const total = performance.now() - t0;
    const gaps = ticks.map((t, i) => t - (i ? ticks[i - 1] : t0));
    return { total, maxGap: Math.max(...gaps), ticks: ticks.length };
  }, cfg);
  console.log(`browser default run: ${out.total.toFixed(0)} ms, ${out.ticks} progress updates, longest gap ${out.maxGap.toFixed(0)} ms`);
  expect(out.total).toBeLessThan(2000);
  expect(out.maxGap).toBeLessThan(250);
});

test('cancel stops within 250 ms and a new run cancels the old one', async ({ page }) => {
  const out = await page.evaluate(async (cfgSrc) => {
    const r = (window as any).__rms;
    const config = { ...new Function('r', `return ${cfgSrc}`)(r), paths: 60000 };
    const c = new AbortController();
    const p = r.runSimulation(config, undefined, c.signal).then(() => 'resolved', (e: Error) => e.name);
    await new Promise((res) => setTimeout(res, 300));
    const t0 = performance.now();
    c.abort();
    const outcome = await p;
    const latency = performance.now() - t0;
    const first = r.runSimulation(config).then(() => 'resolved', (e: Error) => e.name);
    await new Promise((res) => setTimeout(res, 50));
    const second = await r.runSimulation({ ...config, paths: 300 });
    return { outcome, latency, superseded: await first, secondPaths: second.paths.length };
  }, cfg);
  expect(out.outcome).toBe('AbortError');
  expect(out.latency).toBeLessThan(250);
  expect(out.superseded).toBe('AbortError');
  expect(out.secondPaths).toBe(300);
});
