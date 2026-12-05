# sizing-comparison Specification

## Purpose

Shows a trader which position sizing method suits their account. It compares methods on identical simulated trades and ranks them against a growth and drawdown goal the trader sets.

## Requirements

### Requirement: Methods compared on identical trades
The tool SHALL run these methods with the same seed, so that every method faces the same trade outcomes and stop distances:
- fixed lot;
- fixed cash risk;
- % of balance;
- % of remaining room above the ruin level;
- % of balance with drawdown step-down.

The user SHALL be able to switch any method off.

#### Scenario: Same trades for every method
- **WHEN** a comparison runs with seed 7
- **THEN** path 1's sequence of wins, losses and stop distances is the same for every method, up to the point where that method's path stops

#### Scenario: Method switched off
- **WHEN** the user turns off fixed cash risk and runs
- **THEN** results show four methods, and fixed cash risk is not simulated

### Requirement: Match starting risk
With "Match starting risk" on (the default), the tool SHALL set every method's parameter so that its first-trade target risk equals the chosen risk % of the starting balance. Fixed lot uses the midpoint of the stop distance range for this. With the option off, each method uses the parameter the user entered.

#### Scenario: Fixed lot matched
- **WHEN** the starting balance is $10,000, the risk is 1%, the stop range is 15–45 pips and a pip is worth $10 per lot
- **THEN** fixed lot uses 0.33 lots (the $100 target at a 30-pip midpoint is 0.333, rounded down to the lot step)

### Requirement: Default inputs
The tool SHALL open with working defaults:
- $10,000 starting balance;
- 1% risk per trade;
- 250 trading days at 1 trade per day;
- 5,000 paths;
- ruin level at 50% of the starting balance;
- forex instrument at $10 per pip per lot, lot step and minimum lot 0.01;
- stop range 15–45 pips;
- the engine's default edge;
- step-down of 0.5× risk at a 5% drawdown.

#### Scenario: First visit
- **WHEN** a visitor opens `/sizing` with no draft or link
- **THEN** every field shows the defaults, and pressing Run produces results without other input

### Requirement: Goal and ranking
The user SHALL set a drawdown limit as a drawdown depth (default 20%) and the share of paths allowed to reach it (default 5%). The tool SHALL rank the methods by median ending balance among those that meet the limit. It SHALL list the methods that break the limit after them, marked "Breaks drawdown limit", along with the actual share of paths that reached the depth.

#### Scenario: Ranking with one method breaking the limit
- **WHEN** fixed lot reaches a 20% or deeper drawdown in 9% of paths and the other methods do so in 5% or fewer
- **THEN** the ranking lists the four other methods by median ending balance, then fixed lot marked "Breaks drawdown limit (9% of paths)"

#### Scenario: No method meets the limit
- **WHEN** every method breaks the drawdown limit
- **THEN** the tool says "No method meets your drawdown limit at 1% risk. Lower the risk or loosen the limit." and still shows all results

### Requirement: Highest safe risk per method
On request, the tool SHALL sweep risk from 0.25% to 3.00% in 0.25-point steps for each enabled method, with the same seed for every level. For each method it SHALL report the highest risk level that meets the drawdown limit, or "none below 0.25%".

#### Scenario: Sweep result
- **WHEN** the user runs "Find highest safe risk"
- **THEN** each enabled method shows a value such as "1.25%", and a chart plots the share of paths reaching the drawdown depth against risk level for each method

### Requirement: Per-method metrics
For each method, the tool SHALL show:
- median and 5th-percentile ending balance;
- median maximum drawdown;
- share of paths reaching the drawdown depth;
- chance of ruin;
- median and 95th-percentile longest losing streak;
- realized risk per trade as % of balance (minimum, median, maximum);
- counts of over-risk and skipped trades.

Each metric SHALL have a one-sentence explanation.

#### Scenario: Fixed lot risk spread exposed
- **WHEN** the stop range is 15–45 pips and fixed lot is matched to 1%
- **THEN** fixed lot's realized risk on a balance still at $10,000 ranges from 0.50% (15 pips × 0.33 lots × $10 = $49.50) to 1.49% (45 pips = $148.50), while % of balance shows about 1.00% on every trade

### Requirement: Visual comparison
The tool SHALL show:
- a chart of the median equity line of every method with a selectable method's 5–95 and 25–75 bands;
- a maximum drawdown histogram comparing methods;
- a sortable table of the per-method metrics.

Each chart SHALL have a table alternative.

#### Scenario: Select method bands
- **WHEN** the user selects "% of remaining room" in the chart legend
- **THEN** that method's percentile bands are drawn and the other methods show median lines only

### Requirement: Stress test on rankings
With the stress test on, the tool SHALL show the ranking at the base win rate and at −5 and +5 points. It SHALL state whether the top method is the same in all three.

#### Scenario: Ranking changes under stress
- **WHEN** the top method at the base win rate is different from the top method at −5 points
- **THEN** the tool says which method leads at each win rate and that the ranking depends on the edge being accurate

### Requirement: Non-positive expectancy warning
When the expectancy per trade after costs is zero or negative, the tool SHALL show this above the results: "This edge loses money on average after costs. Sizing changes how fast the account shrinks, not whether it does."

#### Scenario: Negative edge
- **WHEN** the win rate is 35% with a 1.5R average win and costs are greater than zero
- **THEN** the warning is shown, and the ranking still displays

### Requirement: Saving and sharing in the sizing tool
The tool SHALL support saving named scenarios, draft autosave, and share links through the site's shared storage and sharing. A saved run summary SHALL include the ranking and each method's median ending balance.

#### Scenario: Shared comparison reproduces
- **WHEN** a user opens a shared sizing link and presses Run
- **THEN** the ranking and the metrics match the sender's run exactly
