# Proposal

## Why

The site's behaviour is well tested, but nothing checks how the pages actually look or scans them for accessibility failures. Visual sloppiness such as overflow, clipped controls, misaligned panels and contrast drift can ship unnoticed, and the mobile layouts of both tools are effectively untested. Now that both tools, both themes and the chart kit exist, an audit with automated safeguards is worth locking in before the interface grows further.

## What Changes

- Audit the home page and both tools in light and dark themes, at desktop and mobile widths, in their empty, results and warning states.
- Add automated visual regression checks (Playwright screenshots with CI-generated baselines) and an axe accessibility scan to the browser test suite, run in CI.
- Extend the token contrast check from the first chart series to every series colour, in both themes.
- Add mobile-viewport browser coverage for the tool pages.
- Fix the failures the audit finds: accessibility violations, contrast below WCAG AA, overflow or clipped content at tested widths, and obvious misalignment. Cosmetic spacing drift found during the audit is recorded in the tasks but not fixed in this change.
- No simulation behaviour or feature changes. No breaking changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `site-shell`: Sharpen the accessibility baseline with responsive rendering at mobile widths, contrast for every chart series colour, and automated visual and accessibility checks that fail the build when the interface regresses.

## Impact

- Tests and tooling: `tests/e2e/**` (new visual and accessibility specs, screenshot baselines), `playwright.config.ts` (mobile project, screenshot settings), `scripts/check-contrast.mjs`, plus one dev dependency, `@axe-core/playwright`, in `package.json` and the lockfile.
- Product code: `src/**` only where the audit finds a failure to fix (layout, styles, accessible names or chart colours). No engine, storage or sharing changes.
- CI: `.github/workflows/ci.yml` already runs the browser suite and the contrast check, so the new checks gate merges once baselines generated in the CI environment are committed.
