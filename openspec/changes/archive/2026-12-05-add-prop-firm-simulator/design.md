# Design

## Context

This change builds on the frozen contract from `setup-site-and-engine` (design D4). It owns `src/features/prop/**`, `src/pages/prop-firm.astro` and one registry line per ruleset (design D5). It runs in parallel with `add-sizing-comparison`. The contract fields it relies on are `Gate.allowTrade`, `Gate.riskOverride`, `Gate.dailyRoom`, `EngineEvent.setBalance` and the `aux` stream. See proposal.md for motivation and the three spec files for behaviour.

## Goals / Non-Goals

**Goals:**
- An 8 × 8 optimizer in about 3 s with default settings.
- Drawdown-style logic as one pure state machine, tested against the hand-worked cases in `specs/prop-firm-rules/spec.md`.
- Expected net results that a reader can check by hand from the per-row and per-column statistics.

**Non-Goals:**
- Real firm presets, scraping or rule updates.
- Concurrent positions, news restrictions, weekend holding rules, or scaling plans that raise the account size.
- Modelling behaviour changes after passing (for example, a trader getting nervous when funded).

## Decisions

### D1. Phases and the funded stage are simulated separately and combined analytically

Each evaluation phase starts on a fresh balance, and so does the funded stage. Their outcomes are therefore independent given the risk levels.

The tool does not simulate every grid cell end to end. Instead it runs:
- **evaluation rows:** one config per (evaluation risk, phase), so 8 × 2 = 16;
- **funded columns:** one config per funded risk, so 8.

That is 24 configs at 2,000 paths in a single `runBatch`, and the grid is then combined in pure code (`combine.ts`):

```
P      = prod(p_phase)                        pass chance per attempt
P_f    = 1 - (1 - P)^N                        funded within N attempts
E[att] = (1 - (1 - P)^N) / P                  (N if P = 0)
E[net] = P_f * E[payout | f] - fee * E[att] + refund * fee * P_f * q1(f)
         q1(f) = P(at least one payout | funded at risk f)
```

- **Failure causes per attempt:** phase 1 causes, plus `p1 ×` phase 2 causes.
- **Days to pass:** the convolution of the per-phase day histograms, conditional on passing.
- **Days to first payout:** a seeded 20,000-draw resample that combines the days spent on failed attempts, the days to pass, and the funded days to the first payout.

Alternative rejected: simulating all 64 cells end to end. That is 2.7× more work and gives the same answer under independence. It would also make the row and column statistics harder to show, because they would not exist as separate numbers.

### D2. Rulesets: `propPhase` and `propFunded`, sharing a drawdown state machine

- `src/features/prop/rules/drawdown.ts` is a pure module: `{ style, maxLossAmount, lockLevel? } → state`. It provides `onIntraTradeHigh(equity)`, `onTradeClose(balance)`, `onDayEnd(balance)` and `breachLevel()`. The four styles are static, trailing EOD, trailing intraday, and trailing until locked (wrapping either trailing style).
- `src/features/prop/rules/daily.ts` covers the daily amount (initial or day-start basis), the equity or balance measure, and the self-imposed daily stop.
- `propPhase` combines these with target, minimum days, holding mode (through `Gate.riskOverride` and one trade per day), time limit or the 120-day cap, consistency, and breach attribution.
- `propFunded` combines these with payouts (through `setBalance`), buffer, lock-after-payout and the horizon.

Both rulesets register in `src/engine/rules/registry.ts`.

### D3. Excursions come from the aux stream

For each trade the ruleset draws from `aux`:
- for a **loss**: a favourable move, `U(0, 2·avgLoserMfeR)`;
- for a **win**: an adverse move, `U(0, 2·avgWinnerMaeR)`.

The draw happens on every trade whether or not the current style needs it. A given aux draw then always means the same thing across styles, and the outcome stream is never touched (contract D3).

Within one trade, the order is: favourable or adverse move first, then the close. This is the order that matters for intraday trailing and for equity-based daily loss.

### D4. Risk is expressed as a starting % of the account size

The grid values and the manual inputs are always "risk on the first trade, as % of account size". `toSizing()` converts them to the selected basis:
- `pctRoom.pct = r · size / maxLossAmount`
- `pctBalance.pct = r`
- `fixedCash.amount = r · size`

`capToDailyRoom` is on by default. This keeps the axes comparable across bases and across templates.

### D5. Ties and the recommendation

The tool marks cells whose result is statistically indistinguishable from the best. The method is a paired bootstrap with 200 resamples, drawing per-path indices once and reusing them in every row and column (valid because seeds are shared). Each resample recomputes `E[net]` for every cell, and a cell is tied when the 95% interval of `best − cell` includes 0.

If every cell is negative, there is no recommendation (spec: Losing edge warning).

### D6. Templates

`src/features/prop/templates.ts` holds three plain-data templates. Their names describe the rule shape, not a firm:
- **2-step classic:** $100,000; 8% / 5%; daily 5% of initial on equity; 10% static; 4 minimum days; no time limit; funded 80% split, payout every 10 trading days, $100 minimum, $500 fee with refund.
- **1-step trailing:** $100,000; 10%; daily 3%; 6% trailing EOD locked at start; 3 minimum days; funded buffer $6,000.
- **Futures EOD trailing:** $50,000; $3,000 target; no daily limit; $2,000 trailing EOD locked at start; 40% consistency; futures instrument at $50 per point, 1-contract step, stop 4–12 points; funded 90% split, $2,000 buffer, $500 minimum, $150 fee.

Validation warns when the funded rules use a style locked at start and the buffer is $0. Every payout would then put the balance on the breach level.

### D7. Component layout

```
PropApp.svelte
 +- RulesPanel       template picker; tabs: Phase 1 | Phase 2 | Funded; fees and attempts
 +- SizingPanel      basis (room default), daily cap, daily stop, trade cap, hold risk
 +- RealismPanel     avg favourable move on losers, avg adverse move on winners, costs (collapsed)
 +- EdgePanel        collapsed one-line summary
 +- RunBar           Optimize / Cancel / progress / Save / Share
 +- Recommendation   one sentence plus the warning slot
 +- NetHeatmap       eval risk rows x funded risk cols, diverging around $0, ties outlined, table alternative
 +- EvalDetail       pass chance, failure cause bars, days-to-pass histogram, fan chart with target/breach lines
 +- FundedDetail     payout distribution, chance of losing the account, days to first payout
```

The heatmap uses a diverging palette centred on $0, so that losses read as losses at a glance. Colours come from the shared tokens and are checked for contrast in both themes.

## Risks / Trade-offs

- **The independence assumption hides behavioural effects** → The methodology note states it plainly. It is exact for the model as specified.
- **Uniform excursion draws are a crude stand-in for real price paths** → The averages are editable, the defaults are shown next to the inputs with a one-line explanation, and the README lists this as a limitation.
- **Ties hide the "best" cell from users who want one number** → The best cell is still named in the sentence. Ties are an outline, not a replacement.
- **2,000 paths per sweep config gives about ±1 percentage point on the pass chance** → Show the confidence band in the cell detail, and use the 5,000-path drill-down for decisions.
- **Templates resemble real firms closely enough to be read as endorsements** → Use generic names and round numbers, plus a line saying they are examples to edit, not any firm's current rules.
