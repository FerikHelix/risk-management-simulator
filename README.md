# Risk management simulator

A static website that runs Monte Carlo simulations of a trading account, so you can compare risk choices by their
spread of outcomes instead of a single projection.

Live site: https://ferikhelix.github.io/risk-management-simulator/

![Home page](docs/screenshot-home.png)

## What it does

- **Sizing comparison** (`/sizing/`). Runs fixed lot, fixed cash, percent of balance, percent of drawdown room and
  step-down sizing on the same simulated trades. Ranks them by median growth among the methods that stay within a
  drawdown limit you set.
- **Prop firm** (`/prop-firm/`). Simulates an evaluation and the funded account after it, including fees, retries,
  payouts and four drawdown styles. Finds the evaluation risk and funded risk with the highest expected payout after
  fees.

Both tools are being built in parallel. Until they land, their pages are placeholders. The plans are in
`openspec/changes/`.

Everything runs in your browser. Saved scenarios stay in your browser's storage (IndexedDB). A share link carries
the whole scenario in the part of the URL after `#`, which browsers never send to a server.

## How the simulation works

1. Each path is one possible sequence of trades. A trade wins, loses or breaks even at the rates you set, with a
   stop distance drawn evenly from your range.
2. Your sizing rule turns a risk amount into lots, rounded down to the lot step (0.01 by default). Trades below the
   minimum lot either use the minimum lot or are skipped, and the results count how often that happened.
3. Commission, spread and slippage come off every trade, scaled by lot size.
4. Every compared option sees the same trades on the same path. Each path's random numbers depend only on the seed
   and the path number, so results do not depend on how the work is split across threads.
5. The same inputs and seed always give the same results.

### Limits of the model

- Every win is the same multiple of the risk, so real results spread wider than these.
- One trade is open at a time.
- The win rate is fixed for the whole run. There are no regime changes, price gaps or news events.

Results describe what happens under your assumptions. They are not predictions and not financial advice.

## Performance

The default scenario (5,000 paths of 250 trades) takes:

| Where | Time |
|---|---|
| Node 24, single thread (`npm run bench`) | about 600 ms |
| Chromium, 4 Web Workers | about 520 ms |

Measured on an AMD Ryzen 5 6600H laptop. The budget is 2 s on a mid-range laptop.

## Run it locally

You need Node 24 or later.

```sh
npm ci
npm run dev
```

Then open http://localhost:4321/.

| Script | What it does |
|---|---|
| `npm run dev` | Development server with reload |
| `npm run build` | Static build into `dist/` |
| `npm run preview` | Serves `dist/` |
| `npm run check` | Type check (`astro check`) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright). Builds under `/rms-test/` with the test harness pages. |
| `npm run lint:copy` | Copy check: emoji, exclamation marks and banned phrases (see `docs/writing.md`) |
| `npm run check:contrast` | WCAG contrast check of every colour token pair, both themes |
| `npm run bench` | Default-scenario benchmark |

Before the first browser test run, install the browser with `npx playwright install chromium`.

## Deployment

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`). The base
path comes from the repository name: a repository called `risk-management-simulator` is served from
`/risk-management-simulator/`, and one called `<owner>.github.io` from `/`.

One-time setup for a new copy of the repository: under Settings, then Pages, set Source to "GitHub Actions".

Pull requests run `.github/workflows/ci.yml`: type check, unit tests, copy check, contrast check, build and
browser tests.

## Project layout

```
src/engine/       simulation engine: seeded streams, sizing, path loop, scheduler, worker pool
src/workers/      the Web Worker entry
src/lib/          storage (IndexedDB), share links, formatting, theme
src/components/   shared UI kit (inputs, charts, saved scenarios, share button)
src/features/     the two tools, one folder each
src/pages/        routes
tests/            unit tests (Vitest) and browser tests (Playwright)
openspec/         plans and specs for each change
```

Three workstreams build this in parallel, and each one owns its own files. `CONTRIBUTING.md` lists who owns what
and how the engine contract may change.
