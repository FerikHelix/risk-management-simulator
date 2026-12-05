# Tasks

## 1. Start against the contract

- [ ] 1.1 Branch from the commit where `setup-site-and-engine` task group 1 is merged, and confirm that `Gate.riskOverride`, `Gate.allowTrade`, `EngineEvent.setBalance` and the `aux` parameter exist as in that change's design D4. Verify that `astro check` passes with imports of each.
- [ ] 1.2 Create the `src/features/prop/` structure and replace the placeholder `App.svelte` with an empty `PropApp`. Verify that `/prop-firm` builds and renders the layout.

## 2. Rule logic (pure, test-first)

- [ ] 2.1 Implement `drawdown.ts` with the four styles and the lock (design D2). Verify with Vitest against every hand-worked scenario in `specs/prop-firm-rules/spec.md`: $90,000 static, $95,000 → $98,000 EOD, $97,300 intraday, $100,000 lock.
- [ ] 2.2 Implement `daily.ts` (amount basis, equity or balance measure, daily stop). Verify the $700-room winning-trade scenario breaches on equity and does not breach on balance.
- [ ] 2.3 Implement excursion draws from `aux` (design D3). Verify that the outcome stream is identical with and without excursions, and that the mean draw over 100k trades is within 2% of the configured average.
- [ ] 2.4 Implement the `propPhase` ruleset: target, minimum days and holding mode, time limit or the 120-day cap, consistency deferral, single-cause attribution including "both on the same trade". Verify the minimum-days scenario (pass at the end of day 4), the deferred consistency pass, the both-limits case counted once, and the "unfinished" reporting.
- [ ] 2.5 Implement the `propFunded` ruleset: payouts through `setBalance`, split, minimum, buffer, lock after first payout, horizon. Verify the $106,000 → $4,800 payout, the room shrinking to $10,000, the $80-below-minimum case and the $53,500 → $52,000 buffer case.
- [ ] 2.6 Register both rulesets in `src/engine/rules/registry.ts`, one line each. Verify that a worker run with `ruleset.id = 'propPhase'` resolves.

## 3. Sizing, combination and optimizer

- [ ] 3.1 Implement `toSizing()` for the room, balance and cash bases from a starting % (design D4). Verify the $104,000 trailing scenario: room gives $1,000 and balance gives $1,040.
- [ ] 3.2 Implement `combine.ts` (pass chance per attempt, chance of being funded, expected attempts, fees, refund, expected payouts, failure causes per attempt, day convolution, first-payout resample). Verify with hand-computed fixtures, including P = 0, P = 1 and N = 1, and the spec's "pass on second attempt" fee example.
- [ ] 3.3 Implement the grid build (24 configs, one `runBatch`, shared seed) and the paired-bootstrap tie marking (design D5). Verify that failure-cause rows sum to 100% and that a fixture with two identical columns marks them tied.
- [ ] 3.4 Implement the losing-edge detection and the no-recommendation state. Verify that 40% / 1.2R with costs shows the exact warning text and no highlighted cell when every cell is negative.
- [ ] 3.5 Measure the default optimizer against the real engine. Verify that it takes about 3 s or less on the reference machine, or reduce the paths per config and show the count in the UI.

## 4. Templates and UI

- [ ] 4.1 Write `templates.ts` with the three generic templates and the zero-buffer validation warning (design D6). Verify that picking "2-step classic" fills the values in the spec scenario, and that a trailing-lock funded setup with a $0 buffer shows the warning.
- [ ] 4.2 Build `RulesPanel`, `SizingPanel`, `RealismPanel` and `EdgePanel`, with units on every field and explanations for the excursion settings. Verify keyboard operation and the copy lint.
- [ ] 4.3 Build `RunBar`, `Recommendation` and `NetHeatmap` (diverging around $0, ties outlined, table alternative). Verify that the recommendation sentence matches the spec format and that the table lists every cell value.
- [ ] 4.4 Build `EvalDetail` and `FundedDetail`, including the fan chart with target and breach lines and the full 5,000-path drill-down for a selected cell. Verify that opening a cell starts a run and replaces the detail on completion.
- [ ] 4.5 Wire up saved scenarios, draft autosave and share links, with the summary holding the recommended pair and the expected net result. Verify with Playwright that a shared link opened in a fresh context gives the same grid and recommendation, and that the link is 2,000 characters or fewer.

## 5. Integration check

- [ ] 5.1 Run the Playwright flow on the preview build with base `/rms-test/`: run each template, drill into the recommended cell, switch the sizing basis, save, reload, share. Then run `npm run lint:copy`. Verify that every step passes and that the copy lint is clean.

## Workflow follow-up

- Archive after `setup-site-and-engine` is archived.
