# Proposal

## Why

Traders pick position sizing and prop-firm risk by gut feel, and most online calculators show a single deterministic outcome. This project is a static website that answers sizing questions with Monte Carlo simulation. Two feature changes (`add-sizing-comparison`, `add-prop-firm-simulator`) will be built in parallel. They need one shared engine, one storage layer and one site shell to build on. This change provides those parts and freezes the contract between them.

## What Changes

- New Astro site, built as static files and deployed to GitHub Pages by GitHub Actions on every push to `main`. Pull requests run CI (typecheck, unit tests, copy lint, build).
- New Monte Carlo engine that runs in the browser off the main thread:
  - Seeded and deterministic.
  - Edge settings are prefilled. The site is a risk tool, not an edge finder.
  - User-selected instrument, with lot step and minimum lot defaulting to 0.01.
  - Five sizing bases (fixed lot, fixed cash, % of balance, % of remaining drawdown room, plus drawdown-step scaling), each with min/max risk caps.
  - A ruleset hook that the prop-firm change plugs into.
- Trade outcomes are generated independently of sizing ("common random numbers"). Every method and every risk level in a comparison sees the same market luck.
- Scenarios are saved in the browser with IndexedDB: named saves, an autosaved draft per tool, and the last result summary. Scenarios can also be shared as a URL with no backend.
- Site shell: layout, navigation, light and dark themes, shared form controls and chart components, and the empty pages `/sizing` and `/prop-firm` that the two feature changes fill.
- Written UI and copy rules. A copy-lint script blocks filler phrases, hype words and emoji from shipping.
- README covering purpose, local development, deployment, model assumptions and limitations.

## Capabilities

### New Capabilities

- `simulation-engine`: Seeded Monte Carlo simulation of trade sequences. Covers edge settings, instrument and lot rounding, sizing bases, the ruleset hook, per-path results, percentile bands, and background execution with progress and cancel.
- `scenario-storage`: Saving, listing, loading, renaming and deleting scenarios in the browser. Also covers draft autosave, versioned records and behaviour when browser storage is unavailable.
- `scenario-sharing`: Encoding a scenario into a URL and restoring it, including versioning and rejection of invalid links.
- `site-shell`: Page layout, navigation, themes, accessibility baseline, copy rules, and serving under the GitHub Pages base path.

### Modified Capabilities

None. This is the first change in the project.

## Impact

- New repository content: Astro project, `src/engine`, `src/workers`, `src/lib/storage`, `src/lib/share`, `src/components/ui`, `src/styles`, `.github/workflows`, `README.md`, `scripts/lint-copy`.
- Dependencies: Astro, Svelte (islands), uPlot (charts), idb (IndexedDB wrapper), Vitest, Playwright.
- `add-sizing-comparison` and `add-prop-firm-simulator` depend on the contract defined in this change's design (section "Shared contract"). They can start once task group 1 of this change is merged.
