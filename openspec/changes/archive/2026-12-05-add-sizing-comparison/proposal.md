# Proposal

## Why

Traders argue fixed lot against percent risk without seeing what each does to their account over hundreds of trades. The answer depends on two things: how much their stop distance varies, and how much drawdown they can tolerate. This tool runs the sizing methods against the same simulated trades and ranks them against a goal the user picks. The result is a concrete pick instead of an opinion.

## What Changes

- New `/sizing` tool page that compares five sizing methods on identical trade sequences: fixed lot, fixed cash risk, % of balance, % of remaining room above a ruin level, and % of balance with drawdown step-down.
- "Match starting risk" (on by default) sets every method to the same dollar risk on the first trade, so the comparison measures behaviour and not starting size.
- Goal picker: the highest median ending balance, subject to a drawdown limit (default: a 20% or deeper drawdown in no more than 5% of paths). Methods are ranked against it, and methods that break the limit are marked.
- "Highest safe risk" sweep: for each method, the largest risk level on a 0.25% grid that still meets the drawdown limit.
- Results per method: ending balance percentiles, drawdown distribution, chance of ruin, losing streaks, realized-risk spread (which exposes fixed lot's hidden variance), and lot-rounding flags.
- Stress test toggle showing whether the ranking holds at win rate −5 and +5 points.
- Plain-language warning when the edge has zero or negative expectancy after costs.
- Uses the shared storage and share links from `setup-site-and-engine`.

## Capabilities

### New Capabilities

- `sizing-comparison`: Comparing position sizing methods on identical simulated trades, ranking them against a user-chosen growth and drawdown goal, and finding each method's highest risk level that meets the goal.

### Modified Capabilities

None.

## Impact

- Code: `src/features/sizing/**`, `src/pages/sizing.astro`. No other shared files are touched (see `setup-site-and-engine` design D5).
- Depends on the frozen contract from `setup-site-and-engine` task group 1 (`src/engine/types.ts`, `runSimulation`, `runBatch`, the UI kit, storage and sharing). Until the engine lands, work proceeds against the stub API.
- No new dependencies.
