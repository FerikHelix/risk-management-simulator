# Spec Delta

## ADDED Requirements

### Requirement: Responsive rendering at mobile widths
Every page SHALL render without horizontal page overflow at a 360px-wide viewport in both themes. Wide content such as tables and charts SHALL scroll or reflow inside its own container rather than widening the page, and every interactive control SHALL remain reachable and usable.

#### Scenario: Tool page at mobile width
- **WHEN** a visitor opens a tool page at a 360px-wide viewport
- **THEN** the page does not scroll horizontally and every input and button can be reached and operated

#### Scenario: Results at mobile width
- **WHEN** a run finishes and results are shown at a 360px-wide viewport
- **THEN** the ranking table and charts stay inside the page width, reachable by scrolling within their own containers

### Requirement: Chart series contrast
Text and essential chart marks SHALL meet WCAG 2.2 AA contrast in both themes for every chart series colour, not only the first series. Chart text SHALL meet at least 4.5:1 against the surface it is drawn on, and essential chart marks SHALL meet at least 3:1.

#### Scenario: Every series checked
- **WHEN** the contrast check runs
- **THEN** all five series colours pass in the light theme and in the dark theme

#### Scenario: Failing series colour
- **WHEN** a series colour falls below its contrast minimum in either theme
- **THEN** the check fails and names the colour and the theme it failed in

### Requirement: Automated accessibility scan
The browser tests SHALL run an automated accessibility scan on every tool page, in both themes and in the empty and results states. A scan SHALL fail the test run when it finds a violation of the accessibility baseline. The scan complements, and does not replace, keyboard-operability checks.

#### Scenario: Clean page passes
- **WHEN** a tool page in either theme has no accessibility violations
- **THEN** the scan passes and the browser tests continue

#### Scenario: Violation fails
- **WHEN** a page gains a control without an accessible name
- **THEN** the scan fails the browser tests and reports the violation

### Requirement: Visual regression baselines
The browser tests SHALL compare rendered pages against committed screenshot baselines for the home page and both tools, covering the empty and results states in both themes at desktop and mobile widths. A difference beyond the agreed tolerance SHALL fail the test run. Baselines for a given state SHALL be reproducible, so re-rendering the same seeded state gives the same screenshot.

#### Scenario: Layout drift detected
- **WHEN** a layout change moves, resizes or recolours a region of a covered page
- **THEN** the visual check fails and shows the differing screenshot

#### Scenario: Same state, same screenshot
- **WHEN** the same seeded run is rendered twice in the same theme and viewport
- **THEN** both screenshots match the baseline within tolerance
