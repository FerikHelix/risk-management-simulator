import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { isUnreadable, openStore, type ScenarioStore } from '../../../src/lib/storage/index.ts';
import { createAutosave } from '../../../src/lib/storage/autosave.ts';

const original = globalThis.indexedDB;
beforeEach(() => { globalThis.indexedDB = new IDBFactory(); });
afterEach(() => { globalThis.indexedDB = original; vi.useRealTimers(); });

const scenario = { risk: 0.01, edge: { winRate: 0.45 } };

describe('scenario storage', () => {
  it('saves and reloads a named scenario across store instances (a page reload)', async () => {
    const a = await openStore();
    expect(a.persistent).toBe(true);
    const saved = await a.save('prop', 'FTMO-style 1% room', scenario);
    const b = await openStore();
    const list = await b.list('prop');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: saved.id, name: 'FTMO-style 1% room', scenario, tool: 'prop', v: 1 });
  });

  it('renames, updates and deletes', async () => {
    const s = await openStore();
    const rec = await s.save('sizing', 'first', scenario);
    await s.rename(rec.id, 'second');
    await s.update(rec.id, { risk: 0.02 });
    expect(await s.get(rec.id)).toMatchObject({ name: 'second', scenario: { risk: 0.02 } });
    await s.remove(rec.id);
    expect(await (await openStore()).list('sizing')).toHaveLength(0);
  });

  it('lists only the scenarios of the requested tool', async () => {
    const s = await openStore();
    await s.save('sizing', 'a', scenario);
    await s.save('prop', 'b', scenario);
    await s.save('prop', 'c', scenario);
    expect((await s.list('prop')).map((r) => (isUnreadable(r) ? '?' : r.name)).sort()).toEqual(['b', 'c']);
    expect(await s.list('sizing')).toHaveLength(1);
  });

  it('marks a record with an unknown version as unreadable and still loads the others', async () => {
    const s = await openStore();
    await s.save('prop', 'good', scenario);
    const db = await openDB('rms', 1);
    await db.put('scenarios', { id: 'bad', v: 99, tool: 'prop', name: 'from the future' });
    db.close();
    const list = await s.list('prop');
    expect(list).toHaveLength(2);
    const bad = list.find((r) => r.id === 'bad')!;
    expect(isUnreadable(bad)).toBe(true);
    expect(list.filter((r) => !isUnreadable(r))).toHaveLength(1);
    await s.remove('bad');
    expect(await s.list('prop')).toHaveLength(1);
  });

  it('stores a run summary but refuses per-path data', async () => {
    const s = await openStore();
    const rec = await s.save('sizing', 'x', scenario);
    await s.setLastRun(rec.id, { at: '2026-12-05T10:00:00Z', metrics: { leader: 'pctBalance', medianEnd: 14210 } });
    expect((await s.get(rec.id))?.lastRun?.metrics.medianEnd).toBe(14210);
    const huge = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`p${i}`, i]));
    await expect(s.setLastRun(rec.id, { at: 'x', metrics: huge })).rejects.toThrow(/limit/);
  });

  it('falls back to memory when IndexedDB cannot be opened', async () => {
    globalThis.indexedDB = { open() { throw new Error('denied'); } } as unknown as IDBFactory;
    const s = await openStore();
    expect(s.persistent).toBe(false);
    const rec = await s.save('sizing', 'temp', scenario);
    expect(await s.get(rec.id)).toMatchObject({ name: 'temp' });
    await s.putDraft('sizing', { a: 1 });
    expect(await s.getDraft('sizing')).toEqual({ a: 1 });
  });

  it('falls back to memory when IndexedDB is missing', async () => {
    // @ts-expect-error simulating a browser without IndexedDB
    globalThis.indexedDB = undefined;
    expect((await openStore()).persistent).toBe(false);
  });

  it('stores preferences', async () => {
    const s = await openStore();
    await s.setPref('theme', 'dark');
    expect(await (await openStore()).getPref('theme')).toBe('dark');
  });
});

describe('draft autosave', () => {
  let store: ScenarioStore;
  beforeEach(async () => { store = await openStore(); });

  it('writes the latest draft within 1 second of the last change', async () => {
    vi.useFakeTimers();
    const auto = createAutosave(store, 'sizing');
    auto.schedule({ winRate: 0.5 });
    auto.schedule({ winRate: 0.45 });
    await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();
    expect(await store.getDraft('sizing')).toEqual({ winRate: 0.45 });
  });

  it('writes nothing until the user edits', async () => {
    await store.putDraft('prop', { mine: true });
    const auto = createAutosave(store, 'prop', 10);
    await new Promise((r) => setTimeout(r, 30));
    await auto.flush();
    expect(await store.getDraft('prop')).toEqual({ mine: true });
  });
});
