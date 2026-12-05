import { openDB, type IDBPDatabase } from 'idb';

export type Tool = 'sizing' | 'prop';

export const RECORD_VERSION = 1;
const DB_NAME = 'rms';
const DB_VERSION = 1;
/** Summaries hold headline numbers only. Anything larger is per-path data and is refused. */
export const MAX_SUMMARY_BYTES = 4096;

export interface RunSummary {
  /** ISO timestamp of the run. */
  at: string;
  metrics: Record<string, string | number | boolean | null>;
}

export interface SavedScenario {
  id: string;
  v: number;
  tool: Tool;
  name: string;
  scenario: unknown;
  lastRun?: RunSummary;
  createdAt: string;
  updatedAt: string;
}

export interface UnreadableRecord {
  id: string;
  unreadable: true;
  /** Why the record could not be read, for display. */
  reason: string;
}

export type ListedRecord = SavedScenario | UnreadableRecord;

export function isUnreadable(r: ListedRecord): r is UnreadableRecord {
  return (r as UnreadableRecord).unreadable === true;
}

export interface ScenarioStore {
  /** False when browser storage could not be opened and saves live only in memory. */
  readonly persistent: boolean;
  list(tool: Tool): Promise<ListedRecord[]>;
  get(id: string): Promise<SavedScenario | undefined>;
  save(tool: Tool, name: string, scenario: unknown): Promise<SavedScenario>;
  update(id: string, scenario: unknown): Promise<SavedScenario>;
  rename(id: string, name: string): Promise<SavedScenario>;
  remove(id: string): Promise<void>;
  setLastRun(id: string, summary: RunSummary): Promise<void>;
  getDraft(tool: Tool): Promise<unknown | undefined>;
  putDraft(tool: Tool, scenario: unknown): Promise<void>;
  getPref<T = unknown>(name: string): Promise<T | undefined>;
  setPref(name: string, value: unknown): Promise<void>;
}

/**
 * Brings a stored record up to the current version. Returns an unreadable marker instead of
 * throwing, so one bad record never hides the others.
 */
export function migrate(raw: unknown): ListedRecord {
  const r = raw as Partial<SavedScenario> | null;
  const id = typeof r?.id === 'string' ? r.id : 'unknown';
  if (!r || typeof r !== 'object') return { id, unreadable: true, reason: 'Not a saved scenario.' };
  if (r.v === RECORD_VERSION) {
    if ((r.tool === 'sizing' || r.tool === 'prop') && typeof r.name === 'string') return r as SavedScenario;
    return { id, unreadable: true, reason: 'Missing tool or name.' };
  }
  // Future versions add their upgrade steps here, oldest first.
  return { id, unreadable: true, reason: `Saved by an unknown version (${String(r.v)}).` };
}

export function checkSummary(summary: RunSummary): void {
  const size = new TextEncoder().encode(JSON.stringify(summary)).length;
  if (size > MAX_SUMMARY_BYTES) {
    throw new Error(`Run summary is ${size} bytes; the limit is ${MAX_SUMMARY_BYTES}. Store headline metrics only.`);
  }
}

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const clone = <T>(x: T): T => structuredClone(x);

function newRecord(tool: Tool, name: string, scenario: unknown): SavedScenario {
  const t = now();
  return { id: newId(), v: RECORD_VERSION, tool, name, scenario: clone(scenario), createdAt: t, updatedAt: t };
}

function byUpdatedDesc(a: ListedRecord, b: ListedRecord): number {
  const ta = isUnreadable(a) ? '' : a.updatedAt;
  const tb = isUnreadable(b) ? '' : b.updatedAt;
  return tb.localeCompare(ta);
}

function idbStore(db: IDBPDatabase): ScenarioStore {
  const mustGet = async (id: string) => {
    const rec = migrate(await db.get('scenarios', id));
    if (isUnreadable(rec)) throw new Error(`Scenario ${id} cannot be read.`);
    return rec;
  };
  return {
    persistent: true,
    async list(tool) {
      // Read every record (the index would skip records too damaged to have a tool field).
      const all = await db.getAll('scenarios');
      return all.map(migrate).filter((r) => isUnreadable(r) || r.tool === tool).sort(byUpdatedDesc);
    },
    async get(id) {
      const rec = migrate(await db.get('scenarios', id));
      return isUnreadable(rec) ? undefined : rec;
    },
    async save(tool, name, scenario) {
      const rec = newRecord(tool, name, scenario);
      await db.put('scenarios', rec);
      return rec;
    },
    async update(id, scenario) {
      const rec = { ...(await mustGet(id)), scenario: clone(scenario), updatedAt: now() };
      await db.put('scenarios', rec);
      return rec;
    },
    async rename(id, name) {
      const rec = { ...(await mustGet(id)), name, updatedAt: now() };
      await db.put('scenarios', rec);
      return rec;
    },
    async remove(id) {
      await db.delete('scenarios', id);
    },
    async setLastRun(id, summary) {
      checkSummary(summary);
      const rec = { ...(await mustGet(id)), lastRun: clone(summary) };
      await db.put('scenarios', rec);
    },
    async getDraft(tool) {
      return db.get('drafts', tool);
    },
    async putDraft(tool, scenario) {
      await db.put('drafts', clone(scenario), tool);
    },
    async getPref(name) {
      return db.get('prefs', name);
    },
    async setPref(name, value) {
      await db.put('prefs', clone(value), name);
    },
  };
}

/** Same interface, kept in memory. Used when IndexedDB cannot be opened. */
export function memoryStore(): ScenarioStore {
  const scenarios = new Map<string, unknown>();
  const drafts = new Map<Tool, unknown>();
  const prefs = new Map<string, unknown>();
  const mustGet = (id: string) => {
    const rec = migrate(scenarios.get(id));
    if (isUnreadable(rec)) throw new Error(`Scenario ${id} cannot be read.`);
    return rec;
  };
  return {
    persistent: false,
    async list(tool) {
      return [...scenarios.values()].map(migrate).filter((r) => isUnreadable(r) || r.tool === tool).sort(byUpdatedDesc);
    },
    async get(id) {
      const rec = migrate(scenarios.get(id));
      return isUnreadable(rec) ? undefined : clone(rec);
    },
    async save(tool, name, scenario) {
      const rec = newRecord(tool, name, scenario);
      scenarios.set(rec.id, rec);
      return clone(rec);
    },
    async update(id, scenario) {
      const rec = { ...mustGet(id), scenario: clone(scenario), updatedAt: now() };
      scenarios.set(id, rec);
      return clone(rec);
    },
    async rename(id, name) {
      const rec = { ...mustGet(id), name, updatedAt: now() };
      scenarios.set(id, rec);
      return clone(rec);
    },
    async remove(id) {
      scenarios.delete(id);
    },
    async setLastRun(id, summary) {
      checkSummary(summary);
      scenarios.set(id, { ...mustGet(id), lastRun: clone(summary) });
    },
    async getDraft(tool) {
      return clone(drafts.get(tool));
    },
    async putDraft(tool, scenario) {
      drafts.set(tool, clone(scenario));
    },
    async getPref(name) {
      return clone(prefs.get(name)) as any;
    },
    async setPref(name, value) {
      prefs.set(name, clone(value));
    },
  };
}

let shared: Promise<ScenarioStore> | null = null;

/** Opens the site's store once per page. Falls back to memory when IndexedDB is unavailable or refused. */
export function getStore(): Promise<ScenarioStore> {
  shared ??= openStore();
  return shared;
}

export async function openStore(): Promise<ScenarioStore> {
  if (typeof indexedDB === 'undefined') return memoryStore();
  try {
    const db = await withTimeout(
      openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          const s = db.createObjectStore('scenarios', { keyPath: 'id' });
          s.createIndex('tool', 'tool');
          db.createObjectStore('drafts');
          db.createObjectStore('prefs');
        },
      }),
      3000,
    );
    return idbStore(db);
  } catch {
    return memoryStore();
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('IndexedDB open timed out')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** For tests: forget the shared store so the next getStore() opens a new one. */
export function resetSharedStore(): void {
  shared = null;
}
