import type { ScenarioStore, Tool } from './index.ts';

export const AUTOSAVE_DELAY_MS = 500;

export interface Autosave {
  /** Call on every user edit. Writes the latest scenario once edits pause. */
  schedule(scenario: unknown): void;
  /** Writes any pending scenario now (e.g. on page hide). */
  flush(): Promise<void>;
  cancel(): void;
}

/**
 * Debounced draft writer. Nothing is written until the first schedule() call, so loading a shared
 * link or a saved scenario never overwrites the stored draft by itself.
 */
export function createAutosave(store: ScenarioStore, tool: Tool, delayMs = AUTOSAVE_DELAY_MS): Autosave {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { scenario: unknown } | null = null;

  const write = async () => {
    timer = null;
    if (!pending) return;
    const { scenario } = pending;
    pending = null;
    await store.putDraft(tool, scenario);
  };

  return {
    schedule(scenario) {
      pending = { scenario };
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void write(), delayMs);
    },
    async flush() {
      if (timer) clearTimeout(timer);
      await write();
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}
