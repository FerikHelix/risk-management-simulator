# Design

## Context

This is a new project with no existing code. Its constraints:
- It is served from GitHub Pages, so it is static only, with no server code, and lives under a `/<repo>/` base path.
- All computation happens in the browser.
- Two feature changes, `add-sizing-comparison` (B) and `add-prop-firm-simulator` (C), are developed in parallel with this one (A). They must therefore be able to code against a contract that does not move.

See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Freeze the engine, storage and UI contract early (task group 1), so that B and C can start.
- Make the engine fast enough that an 8×8 risk sweep feels interactive (roughly 3 seconds or less).
- Make it hard to ship low-effort UI or copy, using written rules plus an automated check.

**Non-Goals:**
- Trade history import, live market data, accounts or a server.
- Concurrent open positions. Trades are sequential, one open at a time.
- Win-size distributions. Wins are a fixed R. This may be revisited later.
- Internationalisation. The site is English only for now.

## Decisions

### D1. Astro + Svelte 5 islands, plain CSS with design tokens

Astro renders static pages and the explanatory text. The interactive tools are Svelte islands (`client:load`).
- **Svelte over Preact or React:** smaller runtime, and reactive form state without boilerplate.
- **Plain CSS with custom properties over Tailwind:** the token set is small, the markup stays readable, and no build plugin is needed.

### D2. TypeScript engine in a pool of Web Workers; WebAssembly rejected

The default run is about 1.25M trade steps, and a 64-cell sweep is about 40M. Plain JavaScript typed-array loops handle that in about 1–3 seconds across a pool of `min(hardwareConcurrency - 1, 4)` workers. WebAssembly would add a second toolchain for a speed-up we don't need.

Paths are split into chunks across the workers. Results are written into transferable `Float32Array`s, and percentiles are computed in a final pass inside a worker.

### D3. Determinism through per-path seeding

Each path gets its own seed, derived as `hash(baseSeed, pathIndex)` with SplitMix32 into an sfc32 generator. Results therefore do not depend on how chunks are split or on worker scheduling (spec: Deterministic seeded runs).

Each path uses **two independent streams**:
- an **outcome stream**: win/loss/breakeven and stop distance, drawn once per trade slot whether or not the trade is taken;
- an **aux stream**: anything a ruleset needs.

This is what makes trade outcomes independent of sizing (spec: Sizing-independent trade outcomes). A skipped trade still consumes its outcome draw.

### D4. Shared contract (frozen in task group 1)

`src/engine/types.ts` is the contract. B and C import from `src/engine/index.ts`, which re-exports the types, the defaults and `runSimulation`/`runBatch`, and from nothing else inside `src/engine`. Changing the contract after task group 1 is merged requires agreement from the owners of all three changes.

Once written, `types.ts` is the source of truth. The sketch below is the original plan. During task 1.3 these additive fields were added: `AccountState.tradesPerDay`, `RecordedEvent.balance`, `PathSummary.underRiskTrades`, and `PathSummary.realizedRiskPct` (min/median/max, which B's realized-risk metric needs).

```ts
export interface EdgeConfig {
  winRate: number;          // 0..1, default 0.5
  breakevenRate: number;    // 0..1, default 0
  avgWinR: number;          // default 1.5
  lossR: number;            // default 1
  stopPoints: { min: number; max: number }; // uniform; default {20, 20}
  tradesPerDay: number;     // integer, default 1
}

export interface InstrumentConfig {
  kind: 'forex' | 'cfd' | 'futures' | 'crypto';
  valuePerPointPerLot: number; // account currency
  lotStep: number;             // default 0.01
  minLot: number;              // default 0.01
  commissionPerLot: number;    // round turn
  spreadSlippagePoints: number;
  minLotPolicy: 'useMin' | 'skip'; // default 'useMin'
}

export type SizingBase =
  | { kind: 'fixedLot'; lots: number }
  | { kind: 'fixedCash'; amount: number }
  | { kind: 'pctBalance'; pct: number }
  | { kind: 'pctRoom'; pct: number };    // of (equity - breachLevel)

export interface SizingConfig {
  base: SizingBase;
  minRisk?: number; maxRisk?: number;   // currency clamps
  ddScaling?: { thresholdPct: number; factor: number };
  capToDailyRoom?: boolean;             // risk <= dailyRoom / tradesLeftToday
}

export interface AccountState {
  startBalance: number; balance: number; peak: number;
  day: number; tradeIndex: number; tradesToday: number;
  dayStartBalance: number;
}

export interface Gate { breachLevel: number; dailyRoom: number | null; allowTrade: boolean;
                        riskOverride?: number }  // e.g. minimum-day holding trades
export type EngineEvent = { type: string; terminal: boolean; data?: Record<string, number>;
  setBalance?: number;   // e.g. payout withdrawal; engine applies after recording the event
  resetPeak?: boolean }; // peak := new balance

export interface TradeRecord { pnl: number; riskTarget: number; riskRealized: number;
                               lots: number; outcome: 'win' | 'loss' | 'be';
                               balanceBefore: number }

export interface RuleSet<C = unknown, S = unknown> {
  id: string;
  init(cfg: C, acct: AccountState): S;
  beforeTrade(s: S, acct: AccountState): Gate;
  afterTrade(s: S, acct: AccountState, t: TradeRecord, aux: () => number): EngineEvent[];
  endOfDay(s: S, acct: AccountState): EngineEvent[];
}

export interface SimConfig {
  startBalance: number; days: number; paths: number; seed: number;
  edge: EdgeConfig; instrument: InstrumentConfig; sizing: SizingConfig;
  ruleset: { id: string; config: unknown };   // registry lookup inside the worker
  stressTest?: boolean;
}

export interface PathSummary { finalBalance: number; maxDdAbs: number; maxDdPct: number;
  longestLosingStreak: number; tradesTaken: number; tradesSkipped: number;
  overRiskTrades: number; events: Array<EngineEvent & { day: number; trade: number }> }

export interface SimResult { config: SimConfig; paths: PathSummary[];
  bands: { p5: Float32Array; p25: Float32Array; p50: Float32Array; p75: Float32Array; p95: Float32Array };
  durationMs: number; variants?: { label: string; result: SimResult }[] }

// Public API (main thread)
export function runSimulation(cfg: SimConfig, onProgress?: (f: number) => void, signal?: AbortSignal): Promise<SimResult>;
export function runBatch(cfgs: SimConfig[], onProgress?: (f: number) => void, signal?: AbortSignal): Promise<SimResult[]>;
```

Rulesets are registered by id in `src/engine/rules/registry.ts`, because functions cannot cross the worker boundary. A ships `personal` (ruin threshold). C adds its rulesets under `src/features/prop/rules/` and registers them with a single line per ruleset in the registry. That registry file is the **only** shared file that C edits.

Intra-trade excursions are drawn by the ruleset itself from the `aux` stream passed to `afterTrade`. An example is the favourable move before a losing trade closes, which intraday trailing drawdown needs. The engine stays unaware of them, and the outcome stream is untouched (D3).

Rulesets can move money in or out through `setBalance`, which is how C models payout withdrawals. The engine records the event first, then applies the balance and the optional peak reset. Equity bands show the balance after the adjustment.

### D5. File ownership for parallel work

| Owner | Paths |
|---|---|
| A | `package.json`, lockfile, `astro.config.mjs`, `tsconfig.json`, `.github/**`, `README.md`, `docs/**`, `scripts/**`, `src/engine/**`, `src/workers/**`, `src/lib/**`, `src/components/ui/**`, `src/layouts/**`, `src/styles/**`, `src/pages/index.astro`, `src/pages/404.astro` |
| B | `src/features/sizing/**`, `src/pages/sizing.astro` (A creates the empty page, then hands it over) |
| C | `src/features/prop/**`, `src/pages/prop-firm.astro` (handed over the same way), one line per ruleset in `src/engine/rules/registry.ts` |

All dependencies are installed by A up front. If B or C needs a new package, the request goes through a small separate PR to `package.json`, so the lockfile has one writer.

### D6. Storage: IndexedDB through `idb`

Database `rms`, version 1, with these stores:
- `scenarios`: key `id` (UUID), value `{ v, tool: 'sizing'|'prop', name, scenario, lastRun?: { at, metrics }, createdAt, updatedAt }`, index on `tool`.
- `drafts`: key `tool`.
- `prefs`: key `name` (theme and similar).

Every write goes through `src/lib/storage/` with `migrate(record)`, so the version rules live in one place. If `indexedDB.open` fails, the same interface is served from a `Map`, plus a flag the UI reads to show the notice once.

Alternative rejected: `localStorage`. It is synchronous, limited to about 5 MB, and stores strings only. The result summaries and future history would outgrow it.

The one exception is the theme preference. It is mirrored into `localStorage` (`rms-theme`), because the inline pre-paint script must read it synchronously to avoid a light flash, and IndexedDB is async. `prefs` keeps a copy as well.

### D7. Share links: versioned JSON, deflated, base64url, in the URL fragment

Format: `#s=1.<base64url(deflate-raw(JSON))>`. It uses the browser's built-in `CompressionStream`, so no dependency is needed. Before use, the decoded JSON is validated against a schema; invalid links are rejected as in the spec.

Using the fragment means the data never reaches the server, and GitHub Pages needs no routing.

Alternative rejected: query parameters per field. They are readable, but too long for prop scenarios and painful to version.

### D8. Base path from the CI environment

`astro.config.mjs` reads `GITHUB_REPOSITORY` during CI:
- `site` = `https://<owner>.github.io`
- `base` = `/<repo>/`
- if the repo is named `<owner>.github.io`, `base` = `/`.

Local development uses `/`. Every internal link goes through `import.meta.env.BASE_URL`, including the worker URLs, which are created with `new URL(..., import.meta.url)`.

### D9. CI and deployment

- `ci.yml` runs on pull requests and on push: install, `astro check`, `vitest run`, `npm run lint:copy`, `astro build`, and a Playwright smoke test against `astro preview`.
- `deploy.yml` runs on push to `main` and through `workflow_dispatch`, using `withastro/action` and then `actions/deploy-pages`. It needs Pages set to "GitHub Actions" in the repository settings, which the README documents.
- Both run on Node 24.

### D10. UI direction

The site should look like a dense, calm instrument panel, not a landing page.
- Neutral greys, one accent colour, and muted semantic red and green. Every colour pair is checked for AA contrast in both themes.
- System font stack with `font-variant-numeric: tabular-nums` on every number.
- No hero images, gradients, glass effects, decorative icons or emoji.
- Layout: inputs in a left column (stacked on mobile), results on the right. The headline numbers come first, then charts, then detail tables.
- Charts use uPlot. The fan chart shows bands at 5–95 and 25–75 with a median line. Every chart has a collapsible table with its key values.

### D11. Copy rules and the copy linter

The writing rules live in `docs/writing.md`:
- sentence case;
- a unit on every number;
- labels name quantities;
- one-sentence metric explanations;
- no emoji, no `!`;
- no hedging filler.

`scripts/lint-copy.mjs` scans `src/**/*.{astro,svelte,ts,md,mdx}` and `README.md` for emoji, for `!` in user-facing strings, and for a banned-phrase list in `scripts/banned-phrases.txt` (for example "unlock", "supercharge", "seamless", "empower", "elevate", "game-changer", "dive into", "in today's fast-paced", "take your trading to the next level", "robust solution"). It prints file:line and exits non-zero. Code comments and test files are excluded.

## Risks / Trade-offs

- **Contract churn while B and C build** → Freeze `types.ts` in task group 1. Later changes need sign-off from all three owners, and only additive fields are allowed without a migration.
- **Worker scheduling differs between browsers** → Per-path seeding (D3) makes results independent of scheduling. A unit test compares 1 worker against 4.
- **`CompressionStream` is missing in very old browsers** → If it's absent, fall back to uncompressed base64url, using version prefix `1u.` so both forms decode.
- **Fixed-R wins understate variance** → This is documented as a model limitation in the README and on the methodology note. A win-size distribution can be added later as an additive `EdgeConfig` field.
- **The copy linter gives false positives inside identifiers** → Lint only string literals and markup text, and allow a per-line `lint-copy-ignore` comment.
- **The base path breaks the worker URL** → The Playwright smoke test runs against a preview build with `base` set to `/rms-test/`.

## Migration Plan

This is a new project, so there's nothing to migrate. One-time GitHub setup:
1. Create the repository.
2. Push `main`.
3. Under Settings → Pages, set the source to "GitHub Actions".
4. The first `deploy.yml` run then publishes the site.

To roll back, re-run the deploy workflow on an earlier commit.
