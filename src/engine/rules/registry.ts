import type { RuleSet } from '../types.ts';
import { personalRuleset } from './personal.ts';
import { propFundedRuleset, propPhaseRuleset } from '../../features/prop/rules/rulesets.ts';

// One line per ruleset. Feature changes add their own line here and touch nothing else in src/engine.
const registry: Record<string, RuleSet<any, any>> = {
  [personalRuleset.id]: personalRuleset,
  [propPhaseRuleset.id]: propPhaseRuleset,
  [propFundedRuleset.id]: propFundedRuleset,
};

export function getRuleset(id: string): RuleSet<any, any> {
  const rs = registry[id];
  if (!rs) throw new Error(`Unknown ruleset "${id}"`);
  return rs;
}

export function rulesetIds(): string[] {
  return Object.keys(registry);
}

/** For tests only: rulesets used in the app must be listed above so workers can find them. */
export function registerRuleset(rs: RuleSet<any, any>): void {
  registry[rs.id] = rs;
}
