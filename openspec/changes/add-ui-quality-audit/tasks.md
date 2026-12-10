# Tasks

## 1. Audit harness setup

- [x] 1.1 Add `@axe-core/playwright` as a devDependency. Verify that `package.json` and the lockfile contain it and `npm run check` still passes.
- [x] 1.2 Extend `scripts/check-contrast.mjs` so all five `--series-*` tokens are checked against `surface` and `surface-2` in both themes, and run `npm run check:contrast`. Verify that the output names every series and theme pair checked, and record any failing pair in a note under this task.
  - Failing pairs before fixes (all light theme, all needs 3:1): series-2 `#f47230` 2.88:1 on surface, 2.57:1 on surface-2; series-3 `#00b894` 2.54:1 on surface, 2.26:1 on surface-2; series-4 `#f2a600` 2.05:1 on surface, 1.83:1 on surface-2; series-5 `#ee7fac` 2.54:1 on surface, 2.27:1 on surface-2. Series-1 and every dark-theme pair pass.
- [x] 1.3 Fix any series colour that fails 1.2 by adjusting the token in `src/styles/tokens.css` to the nearest passing shade that keeps the five series distinguishable. Verify that `npm run check:contrast` passes in both themes.
  - Light theme only, hue and saturation preserved: series-2 `#f47230` to `#f0590d`, series-3 `#00b894` to `#009d7f`, series-4 `#f2a600` to `#b97f00`, series-5 `#ee7fac` to `#e85591`. Dark theme tokens unchanged (already passing).
- [x] 1.4 Add a mobile Playwright project (360px touch viewport, audit spec only) and screenshot settings (animations disabled, small pixel tolerance) to `playwright.config.ts`. Verify that `npx playwright test --list` shows the mobile project running only the audit spec and the existing desktop suite unchanged.
  - Verified at this step: `--list` still shows the original 35 desktop tests in 6 files and no mobile tests yet, because `audit.spec.ts` is created in task group 2. Screenshot tolerance is `maxDiffPixelRatio` 0.002 with animations disabled.

## 2. Audit spec

- [x] 2.1 Write `tests/e2e/audit.spec.ts` responsive assertions: home page and both tools, empty and results states, assert no horizontal page overflow at mobile width. Verify that the spec executes in both projects and reports overflow findings as assertion failures with the offending page and state.
  - Executed in both projects (10 tests each). No horizontal overflow found in any page, state or theme at 360px; assertions pass everywhere, so task 3.1 has nothing to fix unless later screenshot work shows clipping the scroll-width check cannot see.
- [x] 2.2 Add axe accessibility scans to the audit spec for the home page and both tools, in both themes and in the empty and results states, using the WCAG 2a/2aa rule sets. Verify that the scans execute in both projects and report any violation with its rule id and the page, theme and state it was found in.
  - Executed in both projects. Only violations found: `color-contrast` on prop firm results in both themes (8 nodes light, 7 dark) — heatmap cell text `#111111` on blue cell backgrounds at 4.34–4.45:1 against a 4.5:1 minimum. Fix is task 3.2.
- [x] 2.3 Add visual screenshot cases to the audit spec: home empty, and each tool empty and results, in both themes, reached through deterministic states (forced theme, seeded scenario, reduced path counts for results states, animations disabled). Verify that `npx playwright test --list` shows the full page × state × theme matrix in both projects and a run reaches the screenshot comparisons.
  - `--list` shows 20 tests (10 per project). Screenshot comparisons are gated to CI environments (baselines are CI-generated per design D2, so local runs against ubuntu baselines would always differ); machinery verified with `CI=1 --update-snapshots`, which wrote all 20 baselines locally and passed the screenshot comparisons, failing only on the axe violations from 2.2. Locally generated PNGs are temporary inspection copies and are removed before the CI baselines are committed (task 4.1).

## 3. Fixes from the audit (failures only, design D5)

- [x] 3.1 Fix every horizontal overflow or clipped control the audit reports at mobile width, in layout or styles under `src/`. Verify that the responsive assertions in 2.1 pass in both projects at 360px.
  - No overflow or clipped controls found: responsive assertions pass in both projects for every page, state and theme, and mobile screenshots were inspected (inputs, run bars, tables, heatmap, charts) with wide content scrolling inside its containers as the spec allows. No code change needed for this task.
- [x] 3.2 Fix every accessibility violation the scans report (accessible names, ARIA usage, labelling, semantics) in the owning components. Verify that the axe scans in 2.2 pass for every page, theme and state covered, on desktop and mobile.
  - Only violations were the heatmap `color-contrast` failures from 2.2. In `NetHeatmap.svelte` `paint()`, fills whose luminance fails WCAG AA with both white and near-black text are now darkened step by step until white text reaches at least 4.6:1, instead of shipping the failing mid-blue fills. All axe scans pass in both projects after the fix (20/20 audit tests).
- [x] 3.3 Fix obvious misalignment or clipping visible in the audit screenshots. Record cosmetic spacing drift that is not fixed in a note under this task, per design D5. Verify that a re-run of the audit spec shows screenshot differences only where a fix in 3.1–3.3 changed the rendering.
  - Fixed: at 360px the site header squeezed the nav into a narrow column so its items stacked vertically (`src/layouts/Base.astro`); below 560px the nav now takes its own full-width row under the brand and theme toggle, verified in a regenerated mobile screenshot. No clipped controls were found in desktop or mobile screenshots.
  - Cosmetic drift recorded, not fixed (design D5 cap): on desktop the "Longest losing streak" tile value wraps mid-phrase ("7 median, 11 at the / 95th"); wide tables consistently cut columns at their container edge awaiting horizontal scroll, which reads as truncation until scrolled.
  - Screenshot differences after the fixes are confined to the heatmap cell fills from 3.2 and the mobile header from this task; the audit spec re-run passes 20/20 in both projects.

## 4. CI baselines and documentation

- [x] 4.1 Add a manually dispatched CI job that runs the audit spec with `--update-snapshots` on ubuntu and uploads the snapshot directory as a build artifact. Verify that dispatching it produces PNG baselines for both projects in the artifact, and remove any locally generated snapshot PNGs so they are not committed.
  - GitHub only allows dispatching workflows that exist on the default branch (verified: dispatch on this branch returns 404), so the job also runs on pushes to this branch while the workflow is branch-only; manual dispatch takes over after merge (design D2 updated). Push run 48599119345 passed (20/20) and uploaded `visual-baselines` with all 20 PNGs (desktop and mobile, linux suffixes). Locally generated PNGs were deleted before committing.
- [x] 4.2 Commit the CI-generated baselines from 4.1 (download the artifact, place the PNGs under the audit spec's snapshot directory). Verify that a comparison run of the audit spec in CI passes against them with no local snapshot generation.
  - Baselines committed as `b360db6` (20 PNGs, downloaded from run 48599877167's artifact). The following push run 48600396010 passed its compare step against the committed baselines in CI (20/20) before regenerating them, with no local snapshot generation.
- [x] 4.3 Document the baseline workflow in `CONTRIBUTING.md`: how to dispatch the regeneration job, download and commit its artifact, and why locally generated PNGs must not be committed. Verify that the section names the dispatch job and the snapshot directory.
  - Added a "Visual baselines" section to `CONTRIBUTING.md` naming the Update visual baselines workflow, the `visual-baselines` artifact, the compare mode, and `tests/e2e/audit.spec.ts-snapshots/`. Done ahead of task 4.1's dispatch so it ships in the same commit that makes dispatch possible.

## 5. Integration check

- [x] 5.1 Run the full verification suite on the preview build with base `/rms-test/`: `npm run check`, `npm test`, `npm run lint:copy`, `npm run check:contrast`, `npm run build`, and `npm run test:e2e` (desktop suite plus the mobile audit project). Verify that every step passes, the copy lint is clean, and no baseline was generated on the local machine.
  - Results: astro check 0 errors (88 files); unit tests 149 passed; copy lint clean; contrast check passes (66 pairs); build passes; Playwright 52 passed and 3 production-only skipped on the `/rms-test/` preview build, including the mobile audit project. Snapshot directory still contains only the 20 committed linux baselines — no local PNG generated.

## Workflow follow-up

- Archive after the CI-generated baselines are committed and the fix commits are reviewed, so the archived specs match what CI enforces.
