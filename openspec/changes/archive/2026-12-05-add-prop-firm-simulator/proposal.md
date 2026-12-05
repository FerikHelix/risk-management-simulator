# Proposal

## Why

Prop firm traders choose their risk per trade to pass the evaluation and stop there. The choice that matters is the one that maximises money actually paid out after fees, retries and the funded stage. That usually means different risk levels for the evaluation and for the funded account. Most traders also size from their balance, when their real capital is the distance to the breach level. This tool simulates the whole path from evaluation fee to payouts and finds the evaluation and funded risk pair with the highest expected net profit.

## What Changes

- New `/prop-firm` tool page.
- Configurable generic rulesets (no real firm names or presets):
  - one or two evaluation phases;
  - profit target and minimum trading days;
  - optional time limit;
  - daily loss limit;
  - maximum loss in four drawdown styles: static, trailing at end of day, trailing intraday, and trailing until it locks at the starting balance;
  - optional consistency rule.
- Three editable starting templates: "2-step classic", "1-step trailing", "Futures EOD trailing".
- Funded stage simulation:
  - profit split and payout frequency;
  - minimum payout and withdrawal buffer;
  - optional drawdown lock after the first payout;
  - optional evaluation fee refund on the first payout.
- Retries: up to N evaluation attempts (default 3), with each fee counted.
- Sizing basis is selectable. The default is % of remaining room above the breach level, capped by the daily loss room. Balance-based sizing stays available for comparison.
- Optimizer: an 8 × 8 grid of evaluation risk × funded risk, showing expected net profit per cell with the best cell highlighted. Per-level detail covers pass chance, causes of failure, days to pass, payout statistics and chance of losing the funded account.
- Realism settings: adverse move before winning trades and favourable move before losing trades (used by equity-based daily loss and intraday trailing), a per-day trade cap, and a self-imposed daily stop.
- Explicit warning when the edge loses money: higher risk can raise the pass chance while lowering the expected result.

## Capabilities

### New Capabilities

- `prop-firm-rules`: Evaluation and funded account rules as simulated: profit targets, phases, daily and maximum loss in each drawdown style, minimum days, time limits, consistency, and how breaches are attributed.
- `funded-account-simulation`: The funded stage and the money flow around it: payouts, split, buffer, locks, fees, refunds, retries and the expected net result.
- `prop-risk-optimizer`: Sweeping evaluation and funded risk, presenting expected net profit and pass statistics, and recommending a risk pair.

### Modified Capabilities

None.

## Impact

- Code: `src/features/prop/**`, `src/pages/prop-firm.astro`, plus one registry line per ruleset in `src/engine/rules/registry.ts` (see `setup-site-and-engine` design D5).
- Uses `EngineEvent.setBalance` and `Gate.riskOverride` from the frozen contract.
- No new dependencies.
