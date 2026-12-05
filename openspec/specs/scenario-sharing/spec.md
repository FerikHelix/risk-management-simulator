# scenario-sharing Specification

## Purpose

Lets a user share an exact scenario, including its seed, as a link that reproduces the same run for anyone who opens it. It works on static hosting with no backend.

## Requirements

### Requirement: Share link encodes the full scenario
The site SHALL produce a link for the current scenario that encodes every input, including the seed and path count. The encoded data SHALL be in the URL fragment, so it is never sent to the server.

#### Scenario: Reproduce a run from a link
- **WHEN** user A copies the share link after a run and user B opens it in another browser
- **THEN** user B's tool loads identical inputs, and running it produces identical results

### Requirement: Versioned links
Each share link SHALL carry a format version. Links created by older versions SHALL keep loading after the format changes, either directly or by migration.

#### Scenario: Old link after an update
- **WHEN** a link created with format version 1 is opened after the site moves to version 2
- **THEN** the scenario loads, migrated to version 2

### Requirement: Invalid links fail safely
When a link's data is corrupted, truncated or fails validation, the site SHALL show a short error naming the problem. It SHALL then load the default scenario, or the user's draft if one exists. It SHALL NOT run any part of the invalid data.

#### Scenario: Truncated link
- **WHEN** a user opens a share link whose data was cut off
- **THEN** the tool shows "This link is incomplete or damaged. Loaded your last draft instead." and loads the draft

### Requirement: Link length
A share link for any scenario with default-sized inputs SHALL be at most 2,000 characters long.

#### Scenario: Prop scenario link length
- **WHEN** a prop firm scenario with a two-phase evaluation and funded stage is shared
- **THEN** the full link, including the site address, is 2,000 characters or fewer
