# Design

## Context

Behaviour coverage is already strong: unit tests, keyboard/theme/share browser flows, copy lint and a token contrast check all run in CI. What's missing is any check of how pages render. `playwright.config.ts` runs a single desktop-Chromium project, there are no screenshot comparisons and no accessibility scan, and `scripts/check-contrast.mjs` checks only `series-1` of the five chart colours in `src/styles/tokens.css`. Both tools have mobile breakpoints (900px prop, 860px sizing) that no test exercises. See proposal.md for motivation and `specs/site-shell/spec.md` (delta) for the requirements this design satisfies.

## Goals / Non-Goals

**Goals:**

- Make visual regressions, accessibility violations, chart-colour contrast failures and mobile overflow fail CI instead of shipping unnoticed.
- Fix the failures this audit finds, within the agreed cap: accessibility violations, contrast below AA, overflow or clipping at tested widths, and obvious misalignment.

**Non-Goals:**

- Redesign, spacing-token overhaul, or deduplicating the repeated panel CSS. Cosmetic drift found by the audit is recorded, not fixed, in this change.
- New features, simulation changes, or performance budgets.
- Manual screen-reader testing beyond the automated scan and the existing keyboard tests.

## Decisions

### D1. Accessibility scan with axe, as a dev dependency

Add `@axe-core/playwright` (devDependency) and scan each tool page in both themes in the empty and results states, limited to the WCAG 2a/2aa rule sets. Any violation fails the test, matching the spec.

Alternative rejected: staying dependency-free by extending the contrast script and relying on existing keyboard tests. That leaves accessible-name, ARIA and target-size failures undetected, which is most of what the audit is for.

### D2. Screenshot baselines are generated in CI, never locally

Visual comparisons use Playwright `toHaveScreenshot` with a small pixel tolerance (for antialiasing noise, not to hide layout changes) and animations disabled. Baselines are produced by a CI job that runs the audit spec with `--update-snapshots` and uploads the snapshot directory as an artifact; the maintainer reviews the diff and commits the PNGs. The regular CI job only compares. GitHub only allows dispatching workflows that exist on the default branch, so while this workflow lives only on the change branch, pushes to that branch run the update job instead; manual dispatch (update or compare mode) takes over once the workflow reaches the default branch. The generation environment, artifact flow and review step are unchanged.

Determinism comes from the existing test patterns: forced theme per test, the seeded default scenario, waiting for `body[data-ready]` and for results to finish (Run button back, results visible), and lower path counts in results states where a full run is not needed for layout.

Alternative rejected: locally generated baselines with a loose tolerance. Font and canvas rendering differ between the Windows development machine and the ubuntu CI runner, so local baselines would either flake in CI or force a tolerance wide enough to hide real drift.

### D3. A mobile project that runs only the audit spec

Add a second Playwright project at a 360px viewport (touch) whose `testMatch` is limited to the new audit spec, covering responsive overflow, accessibility at mobile width, and mobile screenshots. The existing suite stays desktop-only, so mobile coverage does not double overall runtime or destabilise the established flows.

The overflow requirement is asserted directly (document scroll width against viewport width at each state), not inferred from screenshots, since a full-page screenshot silently expands to fit overflowing content.

Alternative rejected: running the whole suite at mobile widths. Higher cost and flake risk, for flows whose layout behaviour is already covered on desktop.

### D4. Contrast check covers every series colour

Extend `scripts/check-contrast.mjs` so all five `--series-*` tokens are checked at the 3:1 non-text minimum against the surfaces charts sit on (`surface` and `surface-2`), in both themes, joining the existing pair list. If a series fails, adjust that token to the nearest passing shade that keeps the five colours distinguishable, rather than redesigning the palette.

Gridlines, axes strokes and other decorative marks stay out of scope: they are not essential marks carrying meaning on their own, and their text counterparts (`text-2`) are already checked at 4.5:1.

### D5. Fix scope is capped at failures

In scope: axe violations, contrast below AA after D4, horizontal overflow or clipped controls at the tested widths, and misalignment visible in baseline screenshots. Out of scope: spacing drift that renders acceptably, panel-CSS deduplication, and any restyling. Out-of-scope observations are recorded as notes in the task list during implementation so they are not lost.

## Risks / Trade-offs

- **Screenshot flake from chart rendering or timing** → Animations disabled, states waited on deterministically, small tolerance only, projects named in snapshot paths so desktop and mobile baselines cannot collide.
- **CI runner image changes alter fonts and break baselines** → Regenerate through the dispatch job and review the PNG diff before committing, the same as any intentional layout change.
- **Axe false positives, especially around canvas charts** → Scan limited to WCAG 2a/2aa tags on the page DOM; plots are already `aria-hidden` with table alternatives, so genuine failures should be fixable in markup. A rule that cannot pass is escalated rather than silently excluded.
- **Audit runtime grows CI** → Mobile project runs only the audit spec, and results states use seeded runs at reduced path counts where layout does not depend on them.
- **Snapshot diffs are hard to review in a pull request** → Baseline commits are kept separate from fix commits where practical, and the dispatch job's artifact makes the before/after PNGs inspectable.

## Migration Plan

Additive only: new audit spec, baselines, a mobile project, the contrast pairs, one devDependency, and any audit fixes. Rollback is removing the audit spec and project and reverting the fixes; no stored data, scenarios or links are affected. Screenshot baselines land in a follow-up commit generated by the CI dispatch job described in D2, after the fixes are in.
