import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  decodeScenario, encodeScenario, MAX_LINK_LENGTH, readShareParam, registerScenarioSchema, shareUrl,
} from '../../../src/lib/share/index.ts';
import { resolveInitialScenario } from '../../../src/lib/share/load.ts';
import { openStore } from '../../../src/lib/storage/index.ts';

interface Sz { risk: number; seed: number }
const isSz = (d: unknown): d is Sz =>
  !!d && typeof (d as Sz).risk === 'number' && typeof (d as Sz).seed === 'number' && (d as Sz).risk > 0 && (d as Sz).risk < 1;

beforeAll(() => {
  // sizing: version 2, where version 1 stored risk in percent
  registerScenarioSchema<Sz>('sizing', {
    version: 2,
    validate: isSz,
    migrate(from, data) {
      if (from !== 1) throw new Error('no path');
      const d = data as { riskPct: number; seed: number };
      return { risk: d.riskPct / 100, seed: d.seed };
    },
  });
  registerScenarioSchema('prop', { version: 1, validate: (d): d is unknown => typeof d === 'object' && d !== null });
});

const toB64u = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('share links', () => {
  it('round-trips a scenario through a link', async () => {
    const url = await shareUrl('https://ferikhelix.github.io/risk-management-simulator/sizing/', 'sizing', { risk: 0.01, seed: 42 });
    expect(url).toMatch(/#s=1\./);
    const param = readShareParam(new URL(url).hash)!;
    expect(await decodeScenario(param, 'sizing')).toEqual({ ok: true, tool: 'sizing', scenario: { risk: 0.01, seed: 42 } });
  });

  it('decodes the uncompressed fallback format', async () => {
    const value = `1u.${toB64u(JSON.stringify({ t: 'sizing', sv: 2, d: { risk: 0.02, seed: 1 } }))}`;
    expect(await decodeScenario(value, 'sizing')).toMatchObject({ ok: true, scenario: { risk: 0.02, seed: 1 } });
  });

  it('migrates a link made with an older scenario version', async () => {
    const value = `1u.${toB64u(JSON.stringify({ t: 'sizing', sv: 1, d: { riskPct: 1.5, seed: 9 } }))}`;
    expect(await decodeScenario(value, 'sizing')).toEqual({ ok: true, tool: 'sizing', scenario: { risk: 0.015, seed: 9 }, migratedFrom: 1 });
  });

  it('rejects truncated and corrupted links', async () => {
    const good = readShareParam(await encodeScenario('sizing', { risk: 0.01, seed: 42 }))!;
    expect(await decodeScenario(good.slice(0, good.length - 6), 'sizing')).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeScenario(good.replace(/.$/, good.endsWith('A') ? 'B' : 'A').replace(/^1\.(.{3})/, '1.zzz'), 'sizing'))
      .toMatchObject({ ok: false });
    expect(await decodeScenario('garbage!', 'sizing')).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeScenario(`1u.${toB64u('{"t":"sizing","sv":2,"d":{"risk":5,"seed":1}}')}`, 'sizing'))
      .toEqual({ ok: false, reason: 'invalid' });
    expect(await decodeScenario(`9.${toB64u('{}')}`, 'sizing')).toEqual({ ok: false, reason: 'unsupported' });
  });

  it('rejects a link for the other tool', async () => {
    const param = readShareParam(await encodeScenario('prop', { a: 1 }))!;
    expect(await decodeScenario(param, 'sizing')).toEqual({ ok: false, reason: 'wrong-tool', tool: 'prop' });
  });

  it('keeps a two-phase prop scenario link within 2,000 characters', async () => {
    const phase = (target: number) => ({
      accountSize: 100_000, target, daily: { pct: 0.05, amountBasis: 'initial', measure: 'equity' },
      maxLoss: { pct: 0.1, style: 'static', lock: null }, minDays: 4, timeLimitDays: null,
      consistency: null, holdRiskPct: 0.001,
    });
    const fixture = {
      template: '2-step-classic',
      phases: [phase(0.08), phase(0.05)],
      funded: {
        accountSize: 100_000, daily: { pct: 0.05, amountBasis: 'initial', measure: 'equity' },
        maxLoss: { pct: 0.1, style: 'static', lock: null }, split: 0.8, payoutEveryDays: 10, minPayout: 100,
        buffer: 0, lockAfterFirstPayout: false, horizonDays: 120,
      },
      fees: { fee: 500, attempts: 3, refundOnFirstPayout: true },
      sizing: { basis: 'pctRoom', capToDailyRoom: true, dailyStopPct: null, maxTradesPerDay: null, minRisk: null, maxRisk: null },
      realism: { loserMfeAvgR: 0.3, winnerMaeAvgR: 0.4 },
      edge: { winRate: 0.5, breakevenRate: 0, avgWinR: 1.5, lossR: 1, stopPoints: { min: 15, max: 45 }, tradesPerDay: 2 },
      instrument: { kind: 'forex', valuePerPointPerLot: 10, lotStep: 0.01, minLot: 0.01, commissionPerLot: 7, spreadSlippagePoints: 0.8, minLotPolicy: 'useMin' },
      grid: { eval: { from: 0.0025, to: 0.02, step: 0.0025 }, funded: { from: 0.0025, to: 0.02, step: 0.0025 } },
      selected: { evalRisk: 0.01, fundedRisk: 0.005 },
      paths: 5000, sweepPaths: 2000, seed: 2_718_281_828,
    };
    const url = await shareUrl('https://ferikhelix.github.io/risk-management-simulator/prop-firm/', 'prop', fixture);
    expect(url.length).toBeLessThanOrEqual(MAX_LINK_LENGTH);
  });
});

describe('load precedence', () => {
  const defaults = () => ({ risk: 0.01, seed: 1 });

  it('loads a shared link over the draft and leaves the draft unchanged', async () => {
    globalThis.indexedDB = new IDBFactory();
    const store = await openStore();
    await store.putDraft('sizing', { risk: 0.03, seed: 3 });
    const hash = `#${await encodeScenario('sizing', { risk: 0.02, seed: 2 })}`;
    const res = await resolveInitialScenario({ tool: 'sizing', hash, store, defaults, isValidDraft: isSz });
    expect(res).toEqual({ scenario: { risk: 0.02, seed: 2 }, source: 'link' });
    expect(await store.getDraft('sizing')).toEqual({ risk: 0.03, seed: 3 });
  });

  it('falls back to the draft with the damaged-link message', async () => {
    globalThis.indexedDB = new IDBFactory();
    const store = await openStore();
    await store.putDraft('sizing', { risk: 0.03, seed: 3 });
    const full = await encodeScenario('sizing', { risk: 0.02, seed: 2 });
    const res = await resolveInitialScenario({ tool: 'sizing', hash: `#${full.slice(0, -8)}`, store, defaults, isValidDraft: isSz });
    expect(res.source).toBe('draft');
    expect(res.message).toBe('This link is incomplete or damaged. Loaded your last draft instead.');
  });

  it('falls back to defaults when there is no draft', async () => {
    globalThis.indexedDB = new IDBFactory();
    const store = await openStore();
    const res = await resolveInitialScenario({ tool: 'sizing', hash: '#s=1.AAAA', store, defaults, isValidDraft: isSz });
    expect(res).toEqual({ scenario: defaults(), source: 'default', message: 'This link is incomplete or damaged. Loaded the default settings instead.' });
    expect(await resolveInitialScenario({ tool: 'sizing', hash: '', store, defaults, isValidDraft: isSz }))
      .toEqual({ scenario: defaults(), source: 'default', message: undefined });
  });
});
