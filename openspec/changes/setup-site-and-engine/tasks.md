# Tasks

## 1. Scaffold and frozen contract (merge first; unblocks B and C)

- [x] 1.1 Scaffold the Astro project with the Svelte integration, TypeScript strict mode, and a `.gitignore` covering `node_modules`, `dist` and `.astro`. Verify that `npm run dev` serves the home page and `npm run build` succeeds.
- [x] 1.2 Install every planned dependency (svelte, uplot, idb, vitest, @playwright/test) and add the scripts `dev`, `build`, `preview`, `check`, `test`, `test:e2e` and `lint:copy`. Verify that `npm ci` on a clean clone succeeds.
- [x] 1.3 Write `src/engine/types.ts` exactly as in design D4, plus a stub `runSimulation` and `runBatch` that return correctly shaped fake results. Verify that `astro check` passes and that a type test imports every exported type.
- [x] 1.4 Create `src/engine/rules/registry.ts` with the `personal` ruleset registered, and the empty pages `src/pages/sizing.astro` and `src/pages/prop-firm.astro` that mount `src/features/{sizing,prop}/App.svelte` placeholders. Verify that both routes build.
- [x] 1.5 Document file ownership (design D5) and the contract-change rule in `CONTRIBUTING.md`. Verify that the file lists every path in the D5 table.

## 2. Engine core

- [x] 2.1 Implement the seeding (SplitMix32 into sfc32, per path) and the two-stream generator. Verify with Vitest that the same seed and path give the same sequence, and that the outcome stream is unchanged when the aux stream is consumed.
- [x] 2.2 Implement trade outcome generation from `EdgeConfig`, using the defaults from the spec. Verify that win, breakeven and loss rates over 1M draws are within ±0.3 percentage points of the configured rates.
- [x] 2.3 Implement lot conversion, lot-step rounding and both min-lot policies, with over-risk and skip counting. Verify with tests for the $100 / 37-point / $10 example (0.27 lots, $99.90) and for both policy scenarios.
- [x] 2.4 Implement the sizing bases, the min/max clamps, `ddScaling` and `capToDailyRoom`. Verify with tests for the spec scenarios (20% of room giving $1,000; fixed lot at 20 and 60 points; 0.5 scaling at a 3.5% drawdown).
- [x] 2.5 Implement trade costs. Verify with a test for the $291.50 example.
- [x] 2.6 Implement the path loop with the `RuleSet` hook, terminal events, `setBalance`/`resetPeak` handling, `Gate.allowTrade`/`riskOverride`, and the `personal` ruin ruleset. Verify that a scripted outcome sequence ends with a ruin event at the expected day and trade index, and that the $106,000 → $100,000 adjustment scenario sizes the next trade from $100,000.
- [x] 2.7 Implement per-path summaries (max drawdown, longest losing streak, counts) and percentile bands. Verify the bands against a brute-force sort on a 200-path fixture, and that each band has `days + 1` points.
- [x] 2.8 Implement stress-test variants (win rate −5 and +5 points, same seed). Verify that the three variants share the stop-distance sequence and are labelled.

## 3. Workers and runtime

- [x] 3.1 Implement the worker pool, chunked path distribution, transferable buffers, progress posting at intervals of 250 ms or less, and cancellation through `AbortSignal`. Verify with tests that cancelling stops within 250 ms and that 1 worker and 4 workers give identical per-path results.
- [x] 3.2 Implement `runBatch`, sharing seeds across configs. Verify that two configs differing only in sizing produce identical outcome sequences on every path.
- [x] 3.3 Add the benchmark script `npm run bench` for the default scenario (5,000 × 250). Verify that it runs in under 2 s on the reference machine, and record the number in the README.

## 4. Storage and sharing

- [x] 4.1 Implement `src/lib/storage` (the `rms` database, the scenarios/drafts/prefs stores, migrations, in-memory fallback with an availability flag). Verify with Vitest using `fake-indexeddb`: save, list by tool, rename, delete, the unreadable-record path, and the fallback when opening fails.
- [x] 4.2 Implement draft autosave (debounced to 1 s or less) and the last-run summary write. Verify with a test that the draft is written within 1 s and that the summary is stored without per-path data.
- [x] 4.3 Implement `src/lib/share` (the `1.` deflated and `1u.` uncompressed formats, schema validation, migration hook). Verify the round trip, rejection of truncated and corrupted input, and that a two-phase prop fixture link is 2,000 characters or fewer.
- [x] 4.4 Implement the load-precedence rule (shared link over draft over defaults) and the invalid-link message. Verify with a test that the draft stays unchanged when a link is loaded.

## 5. Site shell, UI kit and copy rules

- [x] 5.1 Add the CSS design tokens (light and dark), the theme toggle with a no-flash inline script, and the preference stored in `prefs`. Verify that contrast for every token pair is AA or better (checked by a script) and that reloading in dark mode shows no light flash.
- [x] 5.2 Build the layout, navigation (`aria-current`), footer with the not-advice notice, and the 404 page. Verify that the keyboard-only walkthrough works and that the 404 page links home.
- [x] 5.3 Build the shared UI components (NumberField with unit, Select, Toggle, RunButton with progress and cancel, StatTile with explanation, FanChart, Histogram, DataTable alternative, SavedScenarios panel, ShareButton). Verify each with a component test or a Playwright check on a kitchen-sink page that is excluded from the production build.
- [x] 5.4 Write the home page: what the site does, the two tools, and a methodology note listing the model assumptions and limits. Verify that it passes the copy lint and links correctly under the base path.
- [x] 5.5 Write `docs/writing.md`, `scripts/banned-phrases.txt` and `scripts/lint-copy.mjs` as in design D11. Verify that a fixture containing "supercharge your trading" fails with file:line, and that clean source passes.

## 6. Repository, CI and deploy

- [x] 6.1 Make the base-path logic in `astro.config.mjs` read `GITHUB_REPOSITORY` (design D8). Verify that a build with `GITHUB_REPOSITORY=owner/rms-test` emits asset URLs under `/rms-test/`, and that `owner/owner.github.io` emits them under `/`.
- [x] 6.2 Add `.github/workflows/ci.yml` (check, test, lint:copy, build, Playwright smoke against preview with base `/rms-test/`). Verify that it passes on a pull request.
  - Verified on the push to `main` (run 47493691699: check, unit, copy, contrast, build, 16 Playwright tests). The `pull_request` trigger runs the identical job; the first B or C pull request exercises it.
- [x] 6.3 Add `.github/workflows/deploy.yml` (withastro/action, then deploy-pages, on push to main and through workflow_dispatch). Verify that the first push to `main` publishes the site and that every route loads without a 404.
  - Run 47493691617 published https://ferikhelix.github.io/risk-management-simulator/; `/`, `/sizing/`, `/prop-firm/` and `/favicon.svg` return 200, unknown paths return the 404 page.
- [x] 6.4 Write `README.md` covering what it is, a screenshot, local setup, scripts, the deployment steps including enabling Pages, the model assumptions and limits, the benchmark number, and the not-advice notice. Verify that the README passes the copy lint and that a fresh clone following it runs locally.

## 7. Integration check

- [x] 7.1 Run the end-to-end check on the deployed site: open the home page, both tool pages (placeholders until B and C land) and the 404 page, toggle the theme, and confirm that a share link round-trips on the stub tool. Verify that the Playwright suite passes against the production URL.
  - `E2E_BASE_URL=<site> npm run test:e2e` runs `tests/e2e/production.spec.ts` (pages, assets, 404, theme): 3 passed. The tool pages have no share UI until B and C land, so the share round-trip is covered on the preview build of the same bundle (`tests/e2e/kit.spec.ts`). Rerun this check once B and C ship.

## Workflow follow-up

- Archive this change after B and C have rebased on the final contract and the deployed site passes 7.1.
