# simulation-engine Specification

## Purpose

Simulates many possible futures of a trading account. It takes a fixed edge, an instrument, a sizing rule and an optional ruleset, so that risk choices can be compared by their distribution of outcomes instead of by a single guess.

## Requirements

### Requirement: Deterministic seeded runs
The engine SHALL produce identical results for an identical scenario and seed, regardless of how many background workers run the paths or in what order paths finish.

#### Scenario: Same seed, same result
- **WHEN** a scenario is run twice with seed 42 and 5,000 paths
- **THEN** every path's final balance, maximum drawdown and terminal event are identical across both runs

#### Scenario: Worker count does not change results
- **WHEN** the same scenario and seed run once with one worker and once with four workers
- **THEN** the per-path results are identical

### Requirement: Sizing-independent trade outcomes
For a given seed and path index, the engine SHALL generate the sequence of trade outcomes (win, loss or breakeven, and stop distance) independently of the sizing rule, risk level and ruleset. This ensures that compared configurations face the same market luck.

#### Scenario: Two sizing rules see the same trades
- **WHEN** path 17 is run with fixed-lot sizing and again with 1% of balance sizing, using the same seed
- **THEN** the win/loss/breakeven sequence and stop distances of path 17 are identical in both runs, up to the point where either run stops

### Requirement: Edge settings with defaults
The engine SHALL accept these edge settings: win rate, breakeven rate, average win in R, loss in R, a stop distance range in price points, and trades per day. Every setting SHALL have a default, so a scenario runs without the user entering any edge data. The defaults are a 50% win rate, 0% breakeven, 1.5R average win, 1R loss and 1 trade per day.

#### Scenario: Run with no edge input
- **WHEN** a scenario is run with no edge fields set
- **THEN** the engine uses the default edge settings and completes the run

#### Scenario: Stress-test variants
- **WHEN** stress testing is enabled
- **THEN** the engine also runs the scenario at the win rate minus 5 points and plus 5 points, with the same seed, and returns all three result sets labelled

### Requirement: Instrument and lot rounding
The engine SHALL convert a target risk amount into a lot size. It uses the instrument's value per point per lot and the trade's stop distance, rounds down to the lot step (default 0.01), and applies the minimum lot (default 0.01). Every trade where the realized risk differs from the target risk by more than 10% SHALL be counted and reported.

#### Scenario: Rounding down to the lot step
- **WHEN** the target risk is $100, the stop is 37 points and one lot is worth $10 per point
- **THEN** the engine trades 0.27 lots, with a realized risk of $99.90

#### Scenario: Below the minimum lot with the "use minimum" policy
- **WHEN** the computed lot size is below the minimum lot and the policy is "use minimum lot"
- **THEN** the trade uses the minimum lot, and the run reports how many trades exceeded their target risk and by how much

#### Scenario: Below the minimum lot with the "skip" policy
- **WHEN** the computed lot size is below the minimum lot and the policy is "skip trade"
- **THEN** no trade is placed and the run reports the number of skipped trades

### Requirement: Sizing bases
The engine SHALL support these sizing bases: fixed lot, fixed cash risk, percent of current balance, and percent of remaining room above the ruleset's breach level. Each base SHALL accept an optional minimum and maximum risk amount that clamps the target risk.

#### Scenario: Percent of remaining room
- **WHEN** the balance is $104,000, the breach level is $99,000 and the sizing is 20% of remaining room
- **THEN** the target risk for the next trade is $1,000

#### Scenario: Fixed lot with varying stop distance
- **WHEN** the sizing is fixed at 1.00 lot and two trades have stops of 20 and 60 points at $10 per point
- **THEN** the realized risks are $200 and $600

### Requirement: Drawdown step scaling
The engine SHALL support an optional scaling modifier on any sizing base. It multiplies the target risk by a configured factor while the account is in drawdown from its peak beyond a configured threshold, and it restores the full risk when the account reaches a new peak.

#### Scenario: Cut risk after a 3% drawdown
- **WHEN** scaling is set to 0.5 at a 3% drawdown and the account is 3.5% below its peak
- **THEN** the target risk is half of what the sizing base computes

### Requirement: Trade costs
The engine SHALL subtract costs from every trade. Costs are commission per lot round-turn and spread plus slippage in points, converted with the instrument's value per point. Costs therefore scale with lot size.

#### Scenario: Costs reduce a winning trade
- **WHEN** a 0.50 lot trade wins $300, commission is $7 per lot and spread plus slippage is 1 point at $10 per point per lot
- **THEN** the net result of the trade is $300 - $3.50 - $5.00 = $291.50

### Requirement: Ruleset hook
The engine SHALL accept a ruleset that, before each trade, supplies the breach level, the daily loss room, whether a trade is allowed, and an optional fixed risk. After each trade and at each day's end, the ruleset SHALL be able to emit events, which the engine records with the day and trade index. Events can set a new balance. Some events end the path: a breach, a target reached, or a time limit.

#### Scenario: Terminal event stops the path
- **WHEN** the ruleset emits a breach event after trade 83 on day 41
- **THEN** the path stops, and its result records the event type, trade 83 and day 41

#### Scenario: Ruleset adjusts the balance
- **WHEN** after a trade the ruleset emits a non-terminal event that sets the balance from $106,000 to $100,000
- **THEN** the event is recorded with the balance before the adjustment, the next trade is sized from $100,000, and the path continues

### Requirement: Personal account default ruleset
When no ruleset is given, the engine SHALL use a personal-account ruleset. Its breach level is a user-set ruin threshold, defaulting to 50% of the starting balance.

#### Scenario: Personal account ruin
- **WHEN** no ruleset is given and the balance falls to 50% of the start
- **THEN** the path ends with a ruin event

### Requirement: Per-path and aggregate results
For each path, the engine SHALL return the final balance, the maximum drawdown in currency and in percent, the longest losing streak, the counts of trades taken and skipped, rounding flags, and recorded events. In aggregate, it SHALL return day-by-day equity percentile bands (5th, 25th, 50th, 75th, 95th) and the distributions of final balance and maximum drawdown.

#### Scenario: Percentile bands
- **WHEN** a run of 5,000 paths over 250 days completes
- **THEN** the result contains five equity bands with 251 points each, starting at the starting balance

### Requirement: Background execution with progress and cancel
Simulations SHALL run off the page's main thread. They SHALL report progress at least every 250 ms while running and SHALL stop within 250 ms when cancelled. A run that is started while another is in progress SHALL cancel the earlier run.

#### Scenario: Page stays responsive
- **WHEN** a 5,000-path run is in progress
- **THEN** form inputs and scrolling respond without visible delay, and a progress indicator updates

#### Scenario: Cancel
- **WHEN** the user cancels a running simulation
- **THEN** progress stops within 250 ms and no partial result is shown as final

### Requirement: Run time budget
A single run with default settings (5,000 paths, 250 trades each, no stress test) SHALL complete in under 2 seconds on a mid-range laptop. A mid-range laptop means a 4-core CPU from 2021 or later, using a current Chromium-based or Firefox browser.

#### Scenario: Default run time
- **WHEN** the benchmark scenario runs on the reference machine
- **THEN** the run completes in under 2 seconds, measured from start request to result
