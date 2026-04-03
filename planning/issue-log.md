# Issue & Resolution Log

This document tracks notable issues encountered during development and their resolutions. Use this log to quickly reference past problems and solutions, especially for regression tracking.

---

## [Date] March 2026

### Issue: UI did not show tabs after app start
- **Description:** After initial implementation, the sidebar rendered but the tab layout did not appear. No scenario was selected by default, and clicking "New Scenario" did nothing.
- **Resolution:** Discovered that `window.prompt()` does not work in Electron. Replaced prompt with a React modal dialog for scenario creation. After entering a scenario name, the tabs rendered as expected.

---

_Add new issues below as they arise._
