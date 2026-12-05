import type { ScenarioStore, Tool } from '../storage/index.ts';
import { decodeScenario, failureSentence, readShareParam } from './index.ts';

export type LoadSource = 'link' | 'draft' | 'default';

export interface InitialScenario<T> {
  scenario: T;
  source: LoadSource;
  /** Shown to the user when a link could not be used. */
  message?: string;
}

/**
 * Picks what a tool opens with: a shared link first, then the user's draft, then defaults.
 * Never writes anything; in particular a shared link leaves the stored draft untouched.
 */
export async function resolveInitialScenario<T>(opts: {
  tool: Tool;
  hash: string;
  store: ScenarioStore;
  defaults: () => T;
  /** Validates a stored draft; drafts failing it are ignored. */
  isValidDraft: (d: unknown) => d is T;
}): Promise<InitialScenario<T>> {
  const { tool, hash, store, defaults, isValidDraft } = opts;
  const param = readShareParam(hash);
  let failure: string | undefined;
  if (param !== null) {
    const res = await decodeScenario(param, tool);
    if (res.ok) return { scenario: res.scenario as T, source: 'link' };
    failure = failureSentence(res);
  }
  const draft = await store.getDraft(tool);
  if (draft !== undefined && isValidDraft(draft)) {
    return { scenario: draft, source: 'draft', message: failure && `${failure} Loaded your last draft instead.` };
  }
  return { scenario: defaults(), source: 'default', message: failure && `${failure} Loaded the default settings instead.` };
}
