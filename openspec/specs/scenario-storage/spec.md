# scenario-storage Specification

## Purpose

Keeps a user's scenarios and their latest results in the browser between visits, with no account and no server. A returning user finds their work where they left it.

## Requirements

### Requirement: Save and manage named scenarios
The site SHALL let the user save the current scenario under a name, and list, load, rename and delete saved scenarios. Saved scenarios SHALL persist across page reloads and browser restarts in the same browser profile.

#### Scenario: Save and reload
- **WHEN** the user saves a scenario named "FTMO-style 1% room" and reloads the page
- **THEN** the scenario appears in the saved list with that name and loads with identical settings

#### Scenario: Delete
- **WHEN** the user deletes a saved scenario and confirms
- **THEN** it no longer appears in the list after a reload

### Requirement: Saved scenarios are scoped to their tool
Each saved scenario SHALL record which tool it belongs to: sizing comparison or prop firm. Each tool SHALL list only its own scenarios.

#### Scenario: Tool-specific list
- **WHEN** the user opens the prop firm tool
- **THEN** the saved list shows only scenarios saved from the prop firm tool

### Requirement: Draft autosave
Each tool SHALL autosave its current unsaved inputs no later than 1 second after the last change, and SHALL restore them when the tool is opened again. A scenario opened from a shared link SHALL take precedence over the draft.

#### Scenario: Restore draft
- **WHEN** the user changes the win rate to 45%, closes the tab and reopens the tool
- **THEN** the win rate field shows 45%

#### Scenario: Shared link wins over draft
- **WHEN** the user has a draft and opens a shared scenario link for the same tool
- **THEN** the shared scenario is loaded and the draft is left unchanged in storage

### Requirement: Last result summary
When a run completes, the site SHALL store a summary of its headline metrics with the scenario. It SHALL NOT store full per-path data. The summary is shown in the saved list without re-running the scenario.

#### Scenario: Summary in list
- **WHEN** a saved scenario has completed a run
- **THEN** the saved list shows that run's headline metrics and the date it was run

### Requirement: Versioned records
Every stored record SHALL carry a schema version. When a record from an older version is loaded, the site SHALL migrate it to the current version. When a record cannot be migrated, the site SHALL show it as unreadable and offer deletion, and SHALL NOT crash or silently drop it.

#### Scenario: Unreadable record
- **WHEN** a stored record has an unknown version
- **THEN** the list shows it marked as unreadable with a delete action, and all other records load normally

### Requirement: Storage unavailable
When browser storage is unavailable or refused, the site SHALL keep working with in-memory storage. It SHALL show one notice stating that saves will not survive closing the tab.

#### Scenario: Private browsing without storage
- **WHEN** IndexedDB cannot be opened
- **THEN** simulations run normally, saving works until the tab closes, and a single notice explains the limitation
