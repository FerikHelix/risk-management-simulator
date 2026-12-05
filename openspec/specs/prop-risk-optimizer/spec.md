# prop-risk-optimizer Specification

## Purpose

Finds the evaluation and funded risk levels that give a prop firm trader the best expected net result under their rules and edge. It shows the pass and failure statistics behind that recommendation, so the trader can see the trade-off and not just a single number.

## Requirements

### Requirement: Risk grid sweep
The optimizer SHALL evaluate a grid of evaluation risk × funded risk, by default 0.25% to 2.00% in 0.25-point steps on both axes. Risk is expressed as the starting risk in % of the account size and converted to the selected sizing basis. Every grid level SHALL use the same seed.

#### Scenario: Default sweep
- **WHEN** the user runs the optimizer with default settings
- **THEN** an 8 × 8 grid of expected net results is shown

#### Scenario: Custom grid
- **WHEN** the user sets the evaluation range from 0.5% to 3.0% in 0.5-point steps
- **THEN** the grid has 6 evaluation rows

### Requirement: Recommended pair
The optimizer SHALL highlight the cell with the highest expected net result and describe it in one sentence giving both risk levels, the expected net result, and the chance of being funded. Any cell whose expected net result is within the 95% confidence band of the best cell SHALL be marked as statistically tied.

#### Scenario: Recommendation text
- **WHEN** the best cell is evaluation 1.0%, funded 0.5%
- **THEN** the tool shows a sentence like "Best expected result: 1.0% risk in the evaluation, 0.5% when funded. Expected net $2,940 per trader; 58% get funded within 3 attempts." and marks tied cells

### Requirement: Per-level evaluation detail
For each evaluation risk level, the tool SHALL show:
- the chance of passing all phases in one attempt;
- failures by cause (daily loss, maximum loss, both on the same trade, time limit, unfinished);
- the median and 90th-percentile trading days to pass;
- a fan chart of the balance with target and breach levels marked.

#### Scenario: Failure breakdown sums
- **WHEN** an evaluation risk row is selected
- **THEN** passes plus every failure cause add up to 100% of simulated attempts

### Requirement: Losing edge warning
When the expectancy per trade after costs is zero or negative, the tool SHALL say so above the results. It SHALL explain that higher risk may raise the pass chance while lowering the expected result. If every cell has a negative expected net result, the tool SHALL say that no risk level is profitable under these assumptions, instead of highlighting a best cell.

#### Scenario: Negative edge
- **WHEN** the edge is a 40% win rate at 1.2R with costs
- **THEN** the warning reads "This edge loses money on average after costs. Higher risk can raise your pass chance, but every pass is paid for by more failed fees." and no cell is shown as recommended if all are negative

### Requirement: Single-scenario run
The user SHALL be able to run any grid cell, or a manually entered risk pair, as a full 5,000-path scenario, with all evaluation and funded charts and statistics.

#### Scenario: Drill into a cell
- **WHEN** the user opens a grid cell
- **THEN** a full run at that pair starts, and its results replace the detail panel when complete

### Requirement: Saving and sharing in the prop tool
The tool SHALL support saving named scenarios, draft autosave and share links through the site's shared storage and sharing. A saved run summary SHALL include the recommended pair and its expected net result.

#### Scenario: Shared optimizer reproduces
- **WHEN** a user opens a shared prop link and runs the optimizer
- **THEN** the grid values and the recommended pair match the sender's run exactly
