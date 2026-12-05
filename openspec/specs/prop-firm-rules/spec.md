# prop-firm-rules Specification

## Purpose

Defines how prop firm evaluation and funded account rules are simulated: when a phase passes, when an account breaches and under which cause, and how each drawdown style moves the breach level. Simulated results then match the rules the trader actually faces.

## Requirements

### Requirement: Configurable generic rulesets
The tool SHALL let the user configure, for each of up to two evaluation phases and for the funded stage:
- account size;
- profit target, as a percentage or an amount (evaluation phases only);
- daily loss limit and its basis;
- maximum loss and its drawdown style;
- minimum trading days;
- an optional time limit;
- an optional consistency rule.

The tool SHALL offer three editable templates: "2-step classic", "1-step trailing" and "Futures EOD trailing". It SHALL NOT name or imitate real firms.

#### Scenario: Start from a template
- **WHEN** the user picks "2-step classic"
- **THEN** the form fills with a $100,000 account, phase 1 target 8%, phase 2 target 5%, daily loss 5%, maximum loss 10% static, 4 minimum trading days per phase, no time limit, and every field stays editable

### Requirement: Static maximum loss
For the static style, the breach level SHALL be the starting balance minus the maximum loss, and SHALL never move.

#### Scenario: Static breach
- **WHEN** a $100,000 account with 10% static maximum loss rises to $106,000 and then falls to $90,000
- **THEN** the account breaches for maximum loss when the balance reaches $90,000

### Requirement: Trailing end-of-day maximum loss
For trailing end-of-day, the breach level SHALL be the highest end-of-day balance so far minus the maximum loss amount. It SHALL be updated only at day end, and it never moves down.

#### Scenario: Breach level moves at day end only
- **WHEN** a $100,000 account with a $5,000 end-of-day trailing loss reaches $104,000 during day 1 and closes day 1 at $103,000
- **THEN** the breach level during day 1 stays $95,000, and from day 2 it is $98,000

### Requirement: Trailing intraday maximum loss
For trailing intraday, the breach level SHALL be the highest equity reached so far minus the maximum loss amount. This includes the favourable move a losing trade makes before it closes. That move is drawn per losing trade, uniformly between 0 and twice a configured average (default 0.3R).

#### Scenario: Floating high moves the breach level
- **WHEN** a $5,000 intraday trailing account at a $102,000 peak takes a $1,000-risk trade that first moves +0.3R ($300) and then hits its stop
- **THEN** the breach level rises to $97,300 before the loss, and the balance after the trade is $101,000

### Requirement: Trailing until locked
For trailing-until-locked, the breach level SHALL trail as in the configured trailing style until it reaches the lock level. The lock level defaults to the starting balance. After that, the breach level SHALL stay at the lock level.

#### Scenario: Lock at starting balance
- **WHEN** a $100,000 account with a $2,000 trailing loss and lock at start reaches a peak of $102,000
- **THEN** the breach level becomes $100,000 and stays there, whatever the later peaks

### Requirement: Daily loss limit
The daily loss amount SHALL be a percentage of either the initial balance or the day's starting balance, as configured. A daily breach SHALL occur when the day's low equity reaches or falls below the day's starting balance minus that amount. The measurement SHALL be configurable:
- **Equity:** includes the adverse move a winning trade makes before closing. That move is drawn uniformly between 0 and twice a configured average (default 0.4R).
- **Balance:** closed trades only.

#### Scenario: Winning trade breaches on equity basis
- **WHEN** $700 of daily room is left and a $1,000-risk trade moves 0.8R against the trader before closing as a win, with the equity basis
- **THEN** the account breaches for daily loss

#### Scenario: Same trade on balance basis
- **WHEN** the same trade happens with the balance basis
- **THEN** no breach occurs and the win is booked

### Requirement: Breach attribution
Each failed path SHALL record exactly one cause: daily loss, maximum loss, both on the same trade, time limit, or unfinished at the simulation cap. When one trade breaches both the daily and the maximum loss, the cause SHALL be "daily and maximum loss on the same trade".

#### Scenario: Both limits on one trade
- **WHEN** a single losing trade takes the equity below both the daily breach level and the maximum loss breach level
- **THEN** the path's cause is "daily and maximum loss on the same trade", and it is counted only in that category

### Requirement: Phase pass with minimum trading days
A phase SHALL pass at the end of a day when the balance is at or above the target, the minimum number of trading days is met, and the consistency rule, if enabled, is satisfied. A trading day is a day with at least one trade. If the target is reached before the minimum days are met, the trader SHALL switch to holding mode: one trade per day at a hold risk (default 0.1% of the account size) until the days are met. If holding trades take the balance back below the target, normal sizing resumes.

#### Scenario: Target before minimum days
- **WHEN** the 8% target is reached on trading day 2 with 4 minimum days
- **THEN** days 3 and 4 each take one trade at 0.1% risk, and the phase passes at the end of day 4 if the balance is still at or above the target

### Requirement: Time limit and simulation cap
With a time limit, a phase not passed by the limit SHALL fail with cause "time limit". Without a time limit, each phase SHALL be simulated for at most 120 trading days. Paths still running at that point SHALL be reported as "unfinished" and counted as not passed.

#### Scenario: No time limit
- **WHEN** the time limit is off and a path neither passes nor breaches within 120 trading days
- **THEN** it is reported as "Still trading after 120 days", separately from failures

### Requirement: Consistency rule
When enabled, the consistency rule SHALL require that the largest single-day profit is no more than a configured share of the total profit (default 40%). A phase pass or a payout that would break the rule SHALL be deferred, with trading continuing, until the rule holds. It SHALL NOT be counted as a failure.

#### Scenario: Deferred pass
- **WHEN** the target is reached but one day accounts for 55% of total profit with a 40% rule
- **THEN** the phase does not pass yet and the path keeps trading under normal sizing

### Requirement: Sizing basis for prop accounts
The tool SHALL offer % of remaining room above the breach level (default), % of balance, and fixed cash. Each SHALL be expressed to the user as a starting risk in % of the account size. The daily room cap SHALL be on by default: risk is at most the daily room divided by the trades left today. An optional self-imposed daily stop SHALL end trading for the day after a configured realized loss.

#### Scenario: Room basis in trailing account
- **WHEN** a trailing account is at $104,000 with a breach level of $99,000 and the sizing is matched to a 1% starting risk on a $5,000 room (20% of room)
- **THEN** the next trade risks $1,000, while % of balance at 1% would risk $1,040
