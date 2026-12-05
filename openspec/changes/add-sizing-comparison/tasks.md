# Tasks

## 1. Start against the contract

- [ ] 1.1 Branch from the commit where `setup-site-and-engine` task group 1 is merged, and confirm that `src/engine/types.ts` matches that change's design D4. Verify that `astro check` passes with an import of every type used here.
- [ ] 1.2 Create the `src/features/sizing/` structure and replace the placeholder `App.svelte` with an empty `SizingApp`. Verify that `/sizing` builds and renders the layout.

## 2. Methods, metrics and ranking (pure logic)

- [ ] 2.1 Implement the method presets and `toSizing` with match-starting-risk (design D1). Verify with Vitest: the fixed-lot example in the spec gives 0.33 lots, and % of room at a 50% ruin level gives 2% for a 1% target.
- [ ] 2.2 Implement `metrics.ts` (ending balance percentiles, median maximum drawdown, share of paths reaching the depth, ruin, losing streak percentiles, realized-risk minimum/median/maximum, over-risk and skipped counts). Verify against a hand-built `SimResult` fixture with known answers.
- [ ] 2.3 Implement `rank.ts` and the headline text, covering the limit-breaking and no-method-meets-limit cases. Verify the spec's ranking scenarios, including the exact text of the messages.
- [ ] 2.4 Implement the expectancy-after-costs check (design D4). Verify that 35% / 1.5R with costs is non-positive and that 50% / 1.5R is positive.

## 3. UI

- [ ] 3.1 Build `InputsPanel` with every default from the spec and units on every field, edge collapsed into a one-line summary. Verify that on a first visit the fields show the spec defaults and that Run works with no input.
- [ ] 3.2 Build `RunBar` wired to `runBatch` (progress, cancel, stress test) and the warning slot. Verify that cancelling mid-run leaves no partial result shown as final.
- [ ] 3.3 Build `Headline`, `RankingTable` and `MethodDetails`, using explanations from `copy.ts`. Verify that the table sorts by keyboard and that every metric shows its explanation.
- [ ] 3.4 Build `EquityChart` (medians plus bands for the selected method) and `DrawdownChart`, each with its table alternative. Verify that selecting a method in the legend changes the bands, and that the tables list the plotted values.
- [ ] 3.5 Build the stress-test ranking view (the leader at each win rate, plus the "ranking depends on the edge" message). Verify with a fixture where the leader changes.

## 4. Sweep, persistence and sharing

- [ ] 4.1 Implement "Find highest safe risk" (12 levels × enabled methods at 2,000 paths, in a single `runBatch`) and `SweepChart` with the limit line. Verify that the per-method results match a direct computation on the same batch.
- [ ] 4.2 Measure the default run and the sweep against the real engine. Verify that they take about 2 s or less and about 5 s or less on the reference machine, or apply the 1,000-path fallback and its UI note (design Risks).
- [ ] 4.3 Wire up saved scenarios, draft autosave and share links for the sizing tool, with the summary holding the ranking and the medians. Verify with Playwright that a shared link opened in a fresh context reproduces the same ranking.

## 5. Integration check

- [ ] 5.1 Run the Playwright flow on the preview build with base `/rms-test/`: default run, toggle the stress test, sweep, save, reload, share. Then run `npm run lint:copy`. Verify that every step passes and that the copy lint is clean.

## Workflow follow-up

- Archive after `setup-site-and-engine` is archived, so that this change's spec lands on the final shared capabilities.
