# Design

## Context

This change builds on the frozen contract from `setup-site-and-engine` (design D4) and owns only `src/features/sizing/**` and `src/pages/sizing.astro` (design D5). It runs in parallel with `add-prop-firm-simulator`. Until the real engine lands, development uses the stub `runSimulation` and `runBatch`. See proposal.md for motivation and `specs/sizing-comparison/spec.md` for behaviour.

## Goals / Non-Goals

**Goals:**
- Each method maps to a `SimConfig`, all run together in one `runBatch`, so they share seeds.
- All ranking and metric logic lives in pure functions that run without a browser and are unit-tested.
- The default comparison finishes in about 2 s. The safe-risk sweep finishes in about 5 s.

**Non-Goals:**
- Prop firm rules. That is change C, though % of room here uses the `personal` ruin level.
- Kelly sizing as a method. It may later appear as a reference line, but it is out of scope here.
- Multi-objective optimisation beyond "maximise median subject to a drawdown limit".

## Decisions

### D1. Methods are presets that map to `SizingConfig`

`src/features/sizing/methods.ts` defines a `MethodPreset` per method: an id, a label, and the function `toSizing(inputs, matchStart) => SizingConfig`.

| Method | SizingConfig |
|---|---|
| Fixed lot | `{ base: { kind: 'fixedLot', lots } }`. With matching on, `lots = floorToStep(riskPct·start / (midStop·valuePerPoint))`. |
| Fixed cash | `{ base: { kind: 'fixedCash', amount: riskPct·start } }` |
| % of balance | `{ base: { kind: 'pctBalance', pct: riskPct } }` |
| % of room | `{ base: { kind: 'pctRoom', pct } }`. With matching on, `pct = riskPct·start / (start − ruinLevel)`. |
| % with step-down | `pctBalance` plus `ddScaling: { thresholdPct, factor }` |

Alternative rejected: a separate engine mode per method. That would duplicate sizing logic that the engine already owns.

### D2. One batch per run, one batch per sweep

- **Run:** `runBatch(enabledMethods.map(toSimConfig))` with the same `seed`.
- **Safe-risk sweep:** 12 risk levels × up to 5 methods = 60 configs. They run at **2,000 paths** to keep the sweep near 5 s. The UI says "Sweep uses 2,000 paths per level."
- **Stress test:** sets `stressTest: true` on each config, and the engine returns the variants.

Alternative rejected: a binary search on risk per method. It's fewer runs, but it gives no curve to chart, and the result can depend on noise near the limit.

### D3. Metrics and ranking are pure functions

`src/features/sizing/metrics.ts` takes a `SimResult` and returns a `MethodMetrics`. `src/features/sizing/rank.ts` takes `MethodMetrics[]` and a `Goal` and returns `{ ranked, breaking, headline }`.

- The share of paths reaching the depth is `count(maxDdPct ≥ depth) / paths`.
- Ruin is counted from `personal` ruin events.
- Realized risk percentages come from per-trade data that the engine aggregates per path: minimum, median and maximum of `riskRealized / balanceBefore`.

The headline is also produced here (for example: "% of balance leads: median $14,210, 3.1% of paths hit a 20% drawdown."), so it can be tested as text.

### D4. Expectancy check before running

The expectancy per trade is computed in R, as `winRate·avgWinR − (1 − winRate − beRate)·lossR`, minus costs in R estimated at the matched lot size and midpoint stop. A result at or below zero triggers the warning from the spec. This check runs on the inputs, so the warning appears as soon as the inputs are typed, before any run.

### D5. Component layout

```
SizingApp.svelte
 +- InputsPanel      account, instrument, edge (collapsed "Edge: 50% / 1.5R, change"), risk, goal, methods
 +- RunBar           Run / Cancel / progress / Stress test / Find highest safe risk / Save / Share
 +- Headline         one-sentence verdict plus the warning slot
 +- RankingTable     sortable; "Breaks drawdown limit (x% of paths)" rows last
 +- EquityChart      medians for all methods, bands for the selected one (shared FanChart)
 +- DrawdownChart    overlaid histograms (shared Histogram)
 +- SweepChart       share of paths reaching the depth vs risk, one line per method, limit line
 +- MethodDetails    per-method metric tiles with explanations
```

State is one Svelte store holding the scenario. Draft autosave and share encoding read from that store.

### D6. Copy

Each metric explanation lives in `src/features/sizing/copy.ts`, a single file the copy linter checks. For example:
- **Chance of ruin:** "Share of simulated paths where the balance fell to your ruin level."
- **Realized risk:** "What a trade actually risked as a share of the balance at the time, after lot rounding and stop distance."

## Risks / Trade-offs

- **The stub API hides real performance** → Task 4.2 re-measures against the real engine before archiving. If the sweep is over 5 s, drop it to 1,000 paths and say so in the UI.
- **The ranking is noisy near the limit** → Show the share of paths to one decimal place, and note in the explanation that results within ±1 point of the limit can flip with a different seed.
- **"Match starting risk" for fixed lot depends on the midpoint stop** → The explanation states this, and the realized-risk row makes the effect visible.
- **Users read "highest safe risk" as advice** → It is labelled "Highest risk meeting your limit", and the limit itself is shown next to the result.
