# site-shell Specification

## Purpose

Provides the frame every tool page sits in: layout, navigation, themes, accessibility baseline and the rules for interface text. It also ensures the site works when served from a GitHub Pages project path.

## Requirements

### Requirement: Served under the deployment base path
Every page, asset and internal link SHALL work when the site is served from a sub-path such as `/<repo>/`, and also when it is served from the domain root.

#### Scenario: Project page deployment
- **WHEN** the site is deployed to `https://<user>.github.io/<repo>/`
- **THEN** every navigation link, script, stylesheet and worker loads without a 404

#### Scenario: Unknown route
- **WHEN** a visitor opens a path that does not exist
- **THEN** a 404 page in the site layout is shown, with a link back to the home page

### Requirement: Navigation between tools
Every page SHALL show navigation to the home page, the sizing comparison tool and the prop firm tool, and SHALL mark the current page.

#### Scenario: Current page marked
- **WHEN** the visitor is on the prop firm tool
- **THEN** the navigation marks "Prop firm" as current, both visually and with `aria-current="page"`

### Requirement: Light and dark themes
The site SHALL follow the operating system's colour scheme by default. It SHALL offer a manual light/dark/system toggle, and the choice SHALL be remembered between visits.

#### Scenario: Remember theme
- **WHEN** the visitor selects dark and reloads
- **THEN** the page renders dark with no flash of the light theme

### Requirement: Accessibility baseline
Every interactive control SHALL be reachable and operable by keyboard and SHALL have a visible focus indicator and an accessible name. Text and essential chart marks SHALL meet WCAG 2.2 AA contrast in both themes. Every chart SHALL have a text or table alternative that gives its key values.

#### Scenario: Keyboard-only run
- **WHEN** a keyboard-only user tabs through a tool page
- **THEN** they can edit every input, start a run and reach the results, with focus visible at each step

### Requirement: Interface text rules
Interface text SHALL be plain and specific:
- Every number shows its unit.
- Labels name the quantity, not a benefit.
- Each result metric has one sentence explaining what it means.
- No emoji, no exclamation marks, and no phrase from the project's banned-phrase list.
A build check SHALL fail when shipped text breaks the banned-phrase or emoji rules.

#### Scenario: Banned phrase blocked
- **WHEN** a component's text contains "supercharge your trading"
- **THEN** the copy check fails and names the file and line

#### Scenario: Metric explanation
- **WHEN** a result metric such as "Chance of ruin" is displayed
- **THEN** a one-sentence explanation is available next to it, for example "Share of simulated paths where the balance hit your ruin level before the end."

### Requirement: Not-advice notice
Every tool page SHALL state in one or two sentences that the results are simulations based on the user's assumptions and are not financial advice. The notice SHALL appear in the page footer and not as a modal.

#### Scenario: Footer notice
- **WHEN** any tool page is loaded
- **THEN** the footer contains the notice, and no dialog blocks the page
