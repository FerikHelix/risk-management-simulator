# funded-account-simulation Specification

## Purpose

Simulates the funded stage and the money around it: payouts, profit split, withdrawal buffer, fees, refunds and retries. A risk choice can then be judged by the money the trader actually receives, not only by whether the evaluation passes.

## Requirements

### Requirement: Funded stage after passing
A trader who passes every evaluation phase SHALL start the funded stage on a fresh account at the configured funded size, under the funded rules and at the funded risk level. The funded stage SHALL run for a configured horizon (default 120 trading days) or until a breach.

#### Scenario: Fresh funded account
- **WHEN** a path passes phase 2 with a balance of $105,600
- **THEN** its funded stage starts at the funded account size, not at $105,600

### Requirement: Payouts
Every configured payout interval (default 10 trading days), if the withdrawable profit is at or above the minimum payout, the tool SHALL pay out the withdrawable profit:
- **Withdrawable profit** is the balance minus the starting balance minus the withdrawal buffer.
- **The trader receives** the profit split share of it (default 80%).
- **After the payout**, the balance drops by the full withdrawn amount.

#### Scenario: Payout on static account
- **WHEN** a $100,000 funded account with no buffer is at $106,000 on a payout day, with an 80% split and a $100 minimum
- **THEN** the trader receives $4,800, the balance becomes $100,000, and the static breach level stays at $90,000

#### Scenario: Room shrinks after payout
- **WHEN** the account above pays out with sizing at 10% of remaining room
- **THEN** the next trade risks 10% of $10,000 ($1,000), not 10% of the $16,000 room the account had before the payout

#### Scenario: Below minimum payout
- **WHEN** the withdrawable profit is $80 with a $100 minimum
- **THEN** no payout occurs and trading continues

### Requirement: Withdrawal buffer and lock after first payout
The funded rules SHALL support a withdrawal buffer amount that must stay above the starting balance. They SHALL also support an option that locks a trailing breach level at its current value after the first payout.

#### Scenario: Buffer protects trailing account
- **WHEN** a trailing account starts at $50,000 with a breach level locked at $50,000 and a $2,000 buffer, and reaches $53,500 on a payout day
- **THEN** $1,500 is withdrawn and the balance becomes $52,000

### Requirement: Fees, retries and refund
Each evaluation attempt SHALL cost the configured fee (default $500). After a failed attempt, a new attempt SHALL start from phase 1, up to the configured maximum (default 3 attempts). When fee refund is enabled, the fee of the passing attempt SHALL be returned with the first payout.

#### Scenario: Pass on second attempt
- **WHEN** a trader fails attempt 1, passes attempt 2 and receives a first payout, with a $500 fee and refund enabled
- **THEN** total fees paid are $1,000, $500 of which is refunded with the first payout

### Requirement: Expected net result
For each evaluation and funded risk pair, the tool SHALL report the expected net result per trader: expected trader payouts minus expected fees, plus expected refunds. It SHALL also report:
- the chance of being funded within the attempt limit;
- the expected number of attempts;
- the chance of receiving at least one payout;
- the median days from the first evaluation start to the first payout;
- the chance of losing the funded account within the horizon.

#### Scenario: Net result shown
- **WHEN** an optimizer cell is selected
- **THEN** its detail shows the expected net result and every listed statistic, each with a one-sentence explanation
