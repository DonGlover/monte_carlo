# Issue & Resolution Log

This document tracks notable issues encountered during development and their resolutions. Use this log to quickly reference past problems and solutions, especially for regression tracking.

---

## [Date] March 2026

### Issue: UI did not show tabs after app start
- **Description:** After initial implementation, the sidebar rendered but the tab layout did not appear. No scenario was selected by default, and clicking "New Scenario" did nothing.
- **Resolution:** Discovered that `window.prompt()` does not work in Electron. Replaced prompt with a React modal dialog for scenario creation. After entering a scenario name, the tabs rendered as expected.

---

_Add new issues below as they arise._

## [Date] April 2026

### Issue: Deterministic audit comparisons disagreed on inflation index year labeling
- **Description:** Spreadsheet audit tables often present inflation index as end-of-year values while the engine snapshots currently record start-of-year index (`J[t]`). This created false mismatches in deterministic assertions.
- **Resolution:** Kept engine behavior unchanged and made deterministic tests assert the start-of-year convention explicitly. Added an in-test note documenting the convention.

### Issue: Working-year baseline mismatch from contribution and cash-bucket sequencing
- **Description:** Deterministic 2026 checks failed because engine ordering and formulas differed from audit expectations:
	1. Employer match formula over-credited match amounts.
	2. Contributions were applied before returns.
	3. Cash reserve was not updated in pre-retirement years.
- **Resolution:** Updated simulation flow to align with the audit model:
	1. Employer match now uses `MIN(employee_deferral, salary * match_cap) * match_rate`.
	2. Returns are applied before pre-retirement contributions.
	3. Cash reserve now updates in working years (withdrawals remain retirement-only).

### Note: Stock-lot/RSU contributions remain outside deterministic baseline scope
- **Description:** Audit framework tables include RSU-driven contribution spikes in 2027/2028, but this deterministic engine test path does not ingest stock-lot cashflows directly.
- **Resolution:** Baseline deterministic tests validate core simulation formulas without stock-lot integration. RSU contribution parity will require separate stock-lot-to-simulation integration work.
