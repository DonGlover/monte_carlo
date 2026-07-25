# Implementation Plan: Retirement Monte Carlo Simulator

**TL;DR:** Build a greenfield Electron + React + TypeScript + SQLite desktop app for Monte Carlo retirement simulation, following the 10-phase build order from the spec. Each phase is independently shippable. Total: ~45 implementation steps grouped into 10 phases, plus project scaffolding.

**Source:** `planning/specification.md` (v1.1, March 2026)

---

## Project Structure

```
Monte_Carlo/
├── planning/
│   └── specification.md
├── package.json
├── forge.config.ts                # Electron Forge config
├── vite.main.config.ts
├── vite.renderer.config.ts
├── vite.preload.config.ts
├── tsconfig.json
├── .gitignore
├── src/
│   ├── main/
│   │   ├── index.ts               # Electron main entry
│   │   ├── database/
│   │   │   ├── connection.ts       # SQLite lifecycle (open/close/path config)
│   │   │   ├── migrations/         # Sequential migration files
│   │   │   │   └── 001_initial_schema.ts
│   │   │   └── seed/
│   │   │       └── historical-data.ts   # Damodaran 1928–2024 dataset
│   │   ├── ipc/
│   │   │   ├── register-all.ts     # Registers all IPC handlers
│   │   │   ├── scenario-handlers.ts
│   │   │   ├── person-handlers.ts
│   │   │   ├── account-handlers.ts
│   │   │   ├── income-stream-handlers.ts
│   │   │   ├── budget-item-handlers.ts
│   │   │   ├── stock-lot-handlers.ts
│   │   │   ├── simulation-handlers.ts
│   │   │   ├── export-handlers.ts
│   │   │   └── app-handlers.ts
│   │   └── simulation/
│   │       ├── types.ts            # Shared simulation types
│   │       ├── parametric-engine.ts
│   │       ├── historical-engine.ts
│   │       ├── tax-engine/
│   │       │   ├── interface.ts    # TaxEngine, TaxInputs, TaxResult
│   │       │   ├── flat-rate.ts    # FlatRateTaxEngine
│   │       │   └── factory.ts      # Engine factory (switch on tax_engine_id)
│   │       ├── formulas/
│   │       │   ├── inflation.ts
│   │       │   ├── income.ts       # SS COLA, pension, annuity exclusion ratio
│   │       │   ├── spending.ts     # Flexibility trigger, phase-down, healthcare
│   │       │   ├── withdrawals.ts  # Sequencing, RMD, gross-up, depletion
│   │       │   ├── contributions.ts # Pre-retirement routing
│   │       │   └── portfolio.ts    # Per-account returns, blended return
│   │       └── tables/
│   │           ├── rmd-uniform-lifetime.ts   # IRS Pub 590-B table
│   │           └── irs-annuity-table.ts      # IRS Pub 939 Table V
│   ├── preload/
│   │   └── index.ts                # contextBridge exposing typed IPC API
│   ├── renderer/
│   │   ├── index.html
│   │   ├── main.tsx                # React root
│   │   ├── App.tsx                 # Shell layout (sidebar + content)
│   │   ├── api.ts                  # Typed wrapper around window.electronAPI
│   │   ├── types/
│   │   │   └── models.ts           # TypeScript types mirroring DB schema
│   │   ├── context/
│   │   │   └── ScenarioContext.tsx  # Active scenario state + dispatch
│   │   ├── components/
│   │   │   ├── sidebar/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── ScenarioCard.tsx
│   │   │   │   └── ResetModal.tsx
│   │   │   ├── tabs/
│   │   │   │   ├── InputsTab.tsx
│   │   │   │   ├── BudgetTab.tsx
│   │   │   │   ├── StocksTab.tsx
│   │   │   │   ├── ResultsTab.tsx
│   │   │   │   └── RunTab.tsx
│   │   │   ├── inputs/
│   │   │   │   ├── HouseholdSection.tsx
│   │   │   │   ├── PersonSection.tsx
│   │   │   │   ├── AccountCard.tsx
│   │   │   │   ├── IncomeStreamCard.tsx
│   │   │   │   ├── SimulationAssumptions.tsx
│   │   │   │   └── IncomePreview.tsx
│   │   │   ├── budget/
│   │   │   │   ├── BudgetCategory.tsx
│   │   │   │   └── BudgetLineItem.tsx
│   │   │   ├── stocks/
│   │   │   │   ├── VestedLotsTable.tsx
│   │   │   │   └── UnvestedScheduleTable.tsx
│   │   │   ├── results/
│   │   │   │   ├── RunHistoryTable.tsx
│   │   │   │   ├── SummaryStats.tsx
│   │   │   │   ├── QuickInputsPanel.tsx
│   │   │   │   ├── TweakableField.tsx
│   │   │   │   ├── OutcomeDistributionChart.tsx
│   │   │   │   └── FailureTimingChart.tsx
│   │   │   └── run/
│   │   │       ├── RunControls.tsx
│   │   │       ├── ProgressBar.tsx
│   │   │       └── TimeSeriesChart.tsx
│   │   └── styles/
│   │       └── globals.css
│   └── shared/
│       └── constants.ts            # Shared constants (withdrawal order, account types, etc.)
└── public/
    └── icon.ico
```

---

## Phase 0 — Project Scaffolding

**Goal:** Working Electron window with React rendering "Hello World", build tooling functional.

**Steps:**

0.1. Initialize git repo, `.gitignore` (node_modules, out, dist, .vite, *.db)

0.2. `npm init` → install core deps:
   - `electron`, `@electron-forge/cli`, `@electron-forge/plugin-vite`
   - `react`, `react-dom`, `typescript`, `@types/react`, `@types/react-dom`
   - `better-sqlite3`, `@types/better-sqlite3`
   - `tailwindcss` (for shadcn/ui primitives)
   - Dev: `vite`, `electron-forge Vite plugin configs`

0.3. Create `forge.config.ts`, three Vite configs (main, renderer, preload), `tsconfig.json`

0.4. Create minimal `src/main/index.ts` (BrowserWindow creation), `src/preload/index.ts` (empty contextBridge), `src/renderer/index.html` + `main.tsx` (React root rendering "Hello World")

0.5. Verify: `npm start` opens an Electron window showing React content with HMR working

**Files created:** `package.json`, `forge.config.ts`, `vite.*.config.ts`, `tsconfig.json`, `.gitignore`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `src/renderer/main.tsx`

---

## Phase 1 — Foundation (DB + IPC + Shell)

**Goal:** SQLite connected, schema migrated, IPC boilerplate proven, React app shell with sidebar + tab layout rendering.

**Steps:**

1.1. **SQLite lifecycle** — `src/main/database/connection.ts`: open DB at `app.getPath('userData')/monte-carlo.db`, expose `getDb()` singleton, close on `app.quit`. Use `better-sqlite3` synchronous API.

1.2. **Schema migration runner** — `src/main/database/migrations/`: sequential numbered files. Runner checks a `schema_version` pragma or a `_migrations` table and applies pending migrations in order.

1.3. **Initial migration** (`001_initial_schema.ts`) — CREATE TABLE for all 9 tables from spec sections 3.1–3.9. Use exact column names/types from spec. Add foreign key constraints. Enable WAL mode.

1.4. **Historical data seed** (`src/main/database/seed/historical-data.ts`) — Embed the Damodaran 1928–2024 dataset (97 rows: year, equity_return, bond_return, cpi). Insert on first run if `historical_data` is empty.

1.5. **IPC registration pattern** — `src/main/ipc/register-all.ts`: function called from main `index.ts` that registers all `ipcMain.handle()` handlers. Start with `scenario:list`, `scenario:get`, `scenario:create` as proof of concept.

1.6. **Preload bridge** — `src/preload/index.ts`: `contextBridge.exposeInMainWorld('electronAPI', { ... })` with typed invoke wrappers for the initial IPC channels.

1.7. **Renderer API wrapper** — `src/renderer/api.ts`: typed functions calling `window.electronAPI.*`. All renderer code imports from here, never touches `window.electronAPI` directly.

1.8. **TypeScript model types** — `src/renderer/types/models.ts`: interfaces for `Scenario`, `Person`, `Account`, `IncomeStream`, `BudgetItem`, `StockLot`, `SimulationRun`, `TrialResult`, `HistoricalDataRow`. Also the `Annotated<T>` generic type and `SimParams` interface.

1.9. **App shell UI** — `src/renderer/App.tsx`: two-panel layout per spec 6.1. Left sidebar (240px fixed) with placeholder scenario list and action buttons. Right content area with 5-tab bar (Inputs, Budget, Stocks, Results, Run). Each tab renders a placeholder component.

1.10. **Scenario context** — `src/renderer/context/ScenarioContext.tsx`: React context + useReducer holding active scenario ID and data. Provider wraps the app.

**Verification:**
- App starts, shows sidebar + tab layout
- SQLite DB file created in userData with all 9 tables
- `historical_data` table populated with 97 rows
- `scenario:create` IPC round-trip works (create scenario, verify it appears in `scenario:list` response)

---

## Phase 2 — Single Scenario Inputs

**Goal:** Full Inputs tab, Budget tab, and Stocks tab with all form fields persisting to SQLite.

**Steps:**

2.1. **Complete IPC handlers** — Implement all CRUD IPC handlers:
   - `scenario-handlers.ts`: list, get (joins persons + accounts + income_streams + budget_items + stock_lots), create (with defaults), update, delete (cascade), duplicate (deep clone)
   - `person-handlers.ts`: upsert
   - `account-handlers.ts`: list, upsert, delete, reorder
   - `income-stream-handlers.ts`: list, upsert, delete, reorder
   - `budget-item-handlers.ts`: list, upsert, delete, reorder
   - `stock-lot-handlers.ts`: list, upsert, delete, reorder

2.2. **Preload + API expansion** — Add all new IPC channels to preload bridge and `api.ts`.

2.3. **Inputs tab — Household section** (`HouseholdSection.tsx`): household type toggle (Single/Couple), current year. Toggling to Single deletes person slot 2.

2.4. **Inputs tab — Person section** (`PersonSection.tsx`): all person fields from spec 3.2. Rendered once for Single, twice for Couple. Auto-save on field blur.

2.5. **Inputs tab — Accounts sub-section** (`AccountCard.tsx`): dynamic list per person. Add/remove account cards. Fields: account_type selector, label, balance, equity_alloc_pct (nullable), cost_basis (shown only for taxable), sort_order via drag handle. Multiple same-type accounts allowed.

2.6. **Inputs tab — Income streams** (`IncomeStreamCard.tsx`): dynamic list per person. Type selector (SS/Pension/Annuity/Other). Annuity-specific fields shown conditionally: annuity_type (Qualified/Non-Qualified/Roth), cost_basis, expected_return, basis_recovered (read-only). All streams: amount, start_year, end_year, has_cola, cola_effectiveness, survivor_pct. Sort handles.

2.7. **Inputs tab — Simulation Assumptions** (`SimulationAssumptions.tsx`): all plain scalar sim_params fields. Market returns, inflation, allocation, tax engine selector, cash reserve, withdrawal order, RMD start age, trial count, bootstrap block length, random seed. Saves to `scenarios.sim_params` JSON.

2.8. **Budget tab** (`BudgetTab.tsx`, `BudgetCategory.tsx`, `BudgetLineItem.tsx`): grouped by category per spec. Three amount columns. Active tier selector at top. Add/remove/reorder items per category. **Amounts always entered and displayed as monthly** (DB stores monthly; simulation handler ×12 to get annual). Category subtotals show monthly sums; footer shows monthly grand total (bold) and annual total (grey italic). No toggle.

2.9. **Stocks tab** (`VestedLotsTable.tsx`, `UnvestedScheduleTable.tsx`): two tables per spec. All fields. Computed columns (gross proceeds, gain, tax, net) are read-only derived values. Add/remove rows. Totals row.

2.10. **UI component library setup** — Install and configure shadcn/ui (or equivalent: Radix primitives + Tailwind). Set up form inputs, selects, toggles, drag-and-drop (e.g. @dnd-kit/sortable for reorder).

**Verification:**
- Create scenario → fill all person fields → reload app → data persists
- Add multiple accounts to one person, reorder them, reload → order persists
- Add income streams of each type, verify annuity fields show/hide correctly
- Budget tab: add items in each category, verify 3-tier amounts, subtotals compute correctly
- Stocks tab: add vested + unvested lots, verify computed columns update live
- Switch household type Single→Couple→Single, verify person 2 created/deleted correctly

---

## Phase 3 — Parametric Simulation Engine

**Goal:** Parametric Monte Carlo engine running 1,000 trials, FlatRateTaxEngine, Results tab showing summary stats and run history.

**Steps:**

3.1. **Shared simulation types** (`src/main/simulation/types.ts`): interfaces for `SimulationInput` (assembled from scenario + all child records), `SimulationOutput`, `TrialOutput`, `YearState`, progress event shape.

3.2. **IRS lookup tables** (`src/main/simulation/tables/`):
   - `rmd-uniform-lifetime.ts`: full IRS Pub 590-B Uniform Lifetime Table (ages 72–120)
   - `irs-annuity-table.ts`: IRS Pub 939 Table V single-life expectancy

3.3. **Formula modules** (`src/main/simulation/formulas/`):
   - `inflation.ts`: cumulative inflation index J[t] per spec 12.1
   - `income.ts`: SS COLA with effectiveness dampening (spec 12.2 — exponent on cumulative ratio, NOT multiplier on annual rate), pension/annuity COLA (12.3), non-qualified exclusion ratio with basis recovery tracking (12.4)
   - `spending.ts`: spending flexibility trigger (12.5 — lagged, non-compounding), phase-down (12.6), healthcare cost (12.7 — separate inflation), standard deduction indexing (12.8)
   - `withdrawals.ts`: RMD calculation per account (12.9), tax gross-up (12.10), withdrawal sequencing across type groups then sort_order (12.14), depletion detection
   - `contributions.ts`: pre-retirement contribution routing (12.15) — 401k (employee + employer match), IRA, Roth IRA, taxable
   - `portfolio.ts`: per-account returns with allocation override (12.12), blended portfolio return, cash reserve logic (12.11 — accumulation and drawdown)

3.4. **Tax engine interface + FlatRateTaxEngine** (`src/main/simulation/tax-engine/`):
   - `interface.ts`: `TaxEngine`, `TaxInputs`, `TaxResult` per spec 4.3
   - `flat-rate.ts`: `effectiveIncomeTaxRate × (grossIncome − standardDeduction)` — floor at 0
   - `factory.ts`: factory function mapping `tax_engine_id` → engine instance

3.5. **Parametric engine** (`src/main/simulation/parametric-engine.ts`):
   - Draws equity_return, bond_return, inflation_rate from normal distributions each year using mean/stddev from sim_params
   - Runs N trials (default 1,000)
   - Each trial: year-by-year loop calling formula modules in correct order:
     1. Draw returns + inflation for the year
     2. Update inflation index
     3. Calculate all income streams (SS COLA, pension, annuity with exclusion ratio)
     4. Calculate spending (base with phase-down + flexibility + healthcare)
     5. Calculate taxes on guaranteed income via tax engine
     6. Compute surplus/deficit → cash reserve logic
     7. If portfolio gap > 0: withdrawal sequencing (taxable → tax-deferred with RMD floor → Roth)
     8. Apply contributions (pre-retirement only)
     9. Apply investment returns per account
     10. Check depletion
   - Reports progress every 50 trials via IPC event
   - Returns: success_rate, all percentile stats, per-trial results

3.6. **Simulation IPC handlers** (`src/main/ipc/simulation-handlers.ts`):
   - `simulation:run`: assembles `SimulationInput` from DB, runs engine, stores results in `simulation_runs` + `trial_results`, captures `inputs_snapshot` JSON

---

## Audit Verification Runbook (April 2026)

Use these commands to validate deterministic audit behavior and formula parity:

Primary one-command entrypoint:
1. Full audit suite:
   - `npm run audit`

1. Deterministic baseline + stress scenarios:
   - `npx vitest --run tests/audit-deterministic.test.ts`
2. Formula regression suite:
   - `npx vitest --run tests/phase3-formulas.test.ts`
3. Historical engine + cross-engine parity suite:
   - `npx vitest --run tests/phase4-historical.test.ts`

Expected status:
- All tests pass.
- Deterministic audit file validates baseline years 2026–2033 and stress scenarios A–E.
- Phase 4 includes explicit parity assertion that historical and parametric engines produce identical trial outcomes when both receive the same deterministic return/inflation sequence.
   - `simulation:runs`: returns run history for scenario
   - `simulation:trials`: returns trial_results for a run

3.7. **Results tab — Run history table** (`RunHistoryTable.tsx`): timestamp, engine, trial count, success rate, median balance, note. Permanent rows.

3.8. **Results tab — Summary statistics** (`SummaryStats.tsx`): latest run detail with success rate color indicator (green ≥95%, amber 85–95%, red <85%). Stats table: median, p10, p25, p75, p90, mean, min, max.

3.9. **Run tab — basic controls** (`RunControls.tsx`, `ProgressBar.tsx`): run button, engine selector, optional note field. Progress bar during simulation (updates every 50 trials via IPC event listener).

**Verification:**
- Run parametric simulation with 1,000 trials → results stored in DB
- Success rate and percentile stats display correctly on Results tab
- Run history table accumulates across multiple runs
- Progress bar updates smoothly during simulation
- Verify SS COLA formula: at effectiveness=0.75 over 25 years, benefit should be ~20-25% lower than at effectiveness=1.0
- Verify spending flexibility: bad year followed by good year should reduce then restore spending
- Verify RMD floor: if spending need < RMD, full RMD still withdrawn
- Verify withdrawal order: taxable depleted before tax-deferred before Roth
- Verify inputs_snapshot JSON captures full state including Annotated fields

---

## Phase 4 — Historical Bootstrap Engine

**Goal:** Historical bootstrap engine running alongside parametric. Side-by-side comparison on Results tab.

**Steps:**

4.1. **Historical engine** (`src/main/simulation/historical-engine.ts`):
   - Block construction per spec 12.13: sample blocks of `bootstrap_block_length` (default 5) years from historical_data
   - `start_index` bounded by `total_years - block_length` (93 positions with 97 years, block=5)
   - Stitch blocks to cover full horizon, truncate to exact length
   - CPI from blocks when `inflation_source_historical = 'historical'`, otherwise parametric draw
   - All formula modules reused identically — only the return/inflation source differs

4.2. **Engine selector in simulation handlers** — `simulation:run` handler routes to parametric or historical engine based on request parameter.

4.3. **Results tab — side-by-side comparison** (`SummaryStats.tsx` update): show both engines' stats in the summary table when runs of both types exist for the scenario.

**Verification:**
- Run historical simulation → verify block construction produces correct-length series
- Verify no block runs off the end of the dataset
- Compare parametric vs historical results side by side on Results tab
- Run both engines, verify run history table shows both with correct engine labels
- Verify inflation source toggle: historical CPI path vs parametric draw produces different inflation sequences

---

## Phase 5 — Charts

**Goal:** Three charts: outcome distribution histogram, failure timing chart, single-run time series.

**Steps:**

5.1. **Install Recharts** — add `recharts` dependency

5.2. **Outcome distribution chart** (`OutcomeDistributionChart.tsx`): histogram of ending balances. Two series (parametric + historical) when both exist. Bin width auto-scaled. Displayed on Results tab.

5.3. **Failure timing chart** (`FailureTimingChart.tsx`): bar chart of depleted trials by 3-year age range. Displayed on Results tab. Only shown if failure_count > 0.

5.4. **Time-series chart** (`TimeSeriesChart.tsx`): single-run visualization on Run tab. Lines for: invested portfolio balance, cash reserve, total fixed income, total spending — all plotted by age. Uses data from a single randomly-drawn trial path.

5.5. **Redraw button** on Run tab: generates a new single-run random path for the time-series chart without re-running full simulation.

**Verification:**
- Outcome distribution shows two overlaid histograms when both engine runs exist
- Failure timing chart bins match the depletion_year data in trial_results
- Time-series chart shows plausible lines that match the sim logic (spending flat/declining, portfolio drawdown pattern)
- Redraw button produces visually different paths

---

## Phase 6 — Quick Inputs + Annotations

**Goal:** TweakableField component and Quick Inputs panel on Results tab.

**Steps:**

6.1. **TweakableField component** (`TweakableField.tsx`):
   - Renders input control (via render prop) + info icon
   - Note null/empty → icon at ~20% opacity
   - Note exists → icon fully visible, hover shows tooltip
   - Click icon → inline popover with textarea for editing note
   - Props: `value`, `note`, `onChange(value)`, `onNoteChange(note)`, children render prop

6.2. **Quick Inputs panel** (`QuickInputsPanel.tsx`): ~15 annotated fields grouped into sections (Market Returns, Inflation, Tax & Spending, Budget scenario) per spec 4.2. Each field wrapped in TweakableField. Changes update `scenarios.sim_params` JSON and `active_budget_tier` on the scenario record. Changes ready for next run without tab navigation.

6.3. **Annotated field persistence** — ensure `Annotated<T>` structure (`{ value, note }`) round-trips correctly through sim_params JSON storage and inputs_snapshot capture.

**Verification:**
- Set a note on equity_mean → hover shows tooltip → reload → note persists
- Empty note → icon appears faded → set note → icon becomes visible
- Change Quick Input value → run simulation → inputs_snapshot includes the updated value and note
- All ~15 fields render in correct sections with proper input controls

---

## Phase 7 — Scenario Management

**Goal:** Full sidebar scenario lifecycle: list, create, duplicate, delete, reset.

**Steps:**

7.1. **Sidebar scenario list** (`Sidebar.tsx`, `ScenarioCard.tsx`): cards showing name, last run date, last success rate badge. Active scenario highlighted. Click to switch.

7.2. **New Scenario modal** — name prompt, creates scenario with defaults (Single, current year, flat-rate tax, 1000 trials). Lands on Inputs tab.

7.3. **Duplicate** — right-click context menu on card. Deep clone (all child records). Name suffixed '(copy)'. Run history NOT copied.

7.4. **Delete scenario** — confirmation modal. Deletes scenario + all child records (cascade).

7.5. **Reset Application** (`ResetModal.tsx`):
   - Modal with explanation
   - User must type "RESET" to confirm
   - Archives current DB to timestamped file (`monte-carlo-backup-YYYY-MM-DD.db`) in same directory
   - Wipes DB to empty schema
   - Shows backup path in success message
   - App shows empty state

**Verification:**
- Create 3 scenarios → sidebar shows all 3 with correct badges
- Duplicate scenario → verify all child records copied, run history empty
- Delete scenario → verify cascade removes all child records
- Reset → verify backup file created, DB empty, app shows empty state

---

## Phase 8 — Import from JSON

**Goal:** One-time import of a hand-crafted JSON file (`planning/scenario-import.json`) to pre-populate a scenario. No SheetJS/XLSX dependency — the JSON was generated directly from the source spreadsheet data.

**Steps:**

8.1. **Import handler** (`src/main/ipc/app-handlers.ts` → `app:import_json`):
   - `dialog.showOpenDialog` filtered to `.json`
   - `fs.readFileSync` + `JSON.parse`
   - Validate top-level shape: required keys `scenario`, `persons`, `accounts`, `income_streams`, `budget_items`, `stock_lots`
   - Return preview data (don't save yet): `{ scenarioName, householdType, personCount, accountTotal, incomeStreamCount, budgetItemCount, monthlyBudgetTotal, stockLotCount }`

8.2. **Import save logic** (same handler with `save: true` flag, or separate `app:import_json_save`):
   - Create scenario row → get `scenario_id`
   - Create persons (using `slot` field) → build map `{ 1: personId1, 2: personId2 }`
   - Insert accounts resolving `person_slot` → `person_id`
   - Insert income_streams resolving `person_slot` → `person_id`
   - Insert budget_items (amounts stored directly — no ×12 conversion; budget_amounts_unit must be `"monthly"`)
   - Insert stock_lots

8.3. **ImportModal** (`src/renderer/components/sidebar/ImportModal.tsx`):
   - Shows preview data returned from handler
   - "Import" confirm button → triggers save → refreshes scenario list → selects new scenario → navigates to Inputs tab

8.4. **Preload + API wiring** — add `appImportJson` channel to `src/preload/preload.ts` and `src/renderer/api.ts`

8.5. **Sidebar "Import from File" button** — wired to open `ImportModal`

**Verification:**
- Import `planning/scenario-import.json` → verify all fields mapped correctly
- Verify accounts created with correct `person_id` resolution via `person_slot`
- Verify budget amounts stored as monthly (no ×12 applied)
- Verify scenario lands on Inputs tab after import

---

## Phase 9 — Export

**Goal:** PDF summary report and CSV trial export.

**Steps:**

9.1. **PDF export** (`src/main/ipc/export-handlers.ts` → `export:pdf`):
   - Create a print-optimized hidden BrowserWindow
   - Render report: scenario name, run date, engine, summary stats (both engines), outcome distribution chart, failure timing chart, key inputs summary
   - Use `webContents.printToPDF()`
   - Save to user-chosen path via file dialog

9.2. **CSV export** (`export:csv`):
   - Export `trial_results` for selected run
   - Columns: trial_num, final_balance, depleted, depletion_year
   - Save via file dialog + Node `fs.writeFileSync`

9.3. **Export buttons on Run tab** — PDF summary button, CSV export button (with run selector if multiple runs exist)

**Verification:**
- Export PDF → opens correctly in PDF viewer, contains all specified sections
- Export CSV → opens in Excel, row count matches trial_count, columns correct

---

## Phase 10 — Polish

**Goal:** Final UX improvements, error handling, packaging.

**Steps:**

10.1. **Income Preview table** (`IncomePreview.tsx` on Inputs tab): read-only projected guaranteed income by year. Derives from income_streams. Updates live as fields change.

10.2. **Keyboard shortcuts** — common actions (Ctrl+N new scenario, Ctrl+R run simulation, Ctrl+S save/not needed if auto-save, tab navigation)

10.3. **Error handling** — IPC error boundaries, simulation failure recovery, two-tier input validation system:
   - Hard limits (errors): reject logically impossible values (e.g., equity > 100%, negative raises)
   - Soft limits (warnings): alert on historically unusual but valid values (e.g., salary > $1M/year)
   - Auto-focus and field reset on error for UX feedback
   - Validation rules for 40+ numeric fields; implementation in `src/renderer/utils/validation.ts`

10.4. **Windows installer packaging** — Electron Forge `make` config for Windows NSIS or Squirrel installer. App icon. Product name. Auto-update not needed (local-only).

10.5. **Empty state UX** — when no scenarios exist: prompt to create new or import from spreadsheet.

10.6. **Final QA pass** — test all 10 phases end-to-end on a clean Windows machine.

**Verification:**
- Income Preview matches manual calculation for sample income streams
- Installer produces working .exe on clean Windows machine
- Empty state shown on fresh install
- Error boundaries catch and display simulation failures gracefully

---

## Relevant Files

- `planning/specification.md` — authoritative reference for all logic, especially Section 12 (Calculation Reference)
- `src/main/simulation/formulas/*` — must implement spec sections 12.1–12.15 exactly
- `src/main/simulation/parametric-engine.ts` — core trial loop calling formulas in correct order
- `src/main/simulation/historical-engine.ts` — block bootstrap per spec 12.13
- `src/main/simulation/tax-engine/interface.ts` — `TaxEngine`, `TaxInputs`, `TaxResult` per spec 4.3
- `src/main/database/migrations/001_initial_schema.ts` — all 9 tables per spec sections 3.1–3.9
- `src/renderer/components/results/TweakableField.tsx` — `Annotated<T>` UI per spec 4.2
- `src/preload/index.ts` — contextBridge; never expose Node APIs directly

## Verification (Cross-cutting)

1. After each phase: app starts, no regressions in previously completed phases
2. Phase 3 (engine): unit tests for each formula module against known values from spec section 12
3. Phase 3: verify SS COLA exponent formula vs the "common mistake" warning in spec 12.2
4. Phase 3: verify spending flexibility is lagged + non-compounding per spec 12.5
5. Phase 4: verify block sampling bounds per spec 12.13
6. Phase 7: verify reset creates timestamped backup before wipe
7. Full end-to-end: create scenario → fill inputs → run both engines → view results → export PDF/CSV → duplicate → reset → import .json

## Decisions

- **Follow spec's 10-phase build order exactly** — each phase is independently shippable and testable
- **Phase 0 added** for project scaffolding (not in spec's build order but necessary)
- **No bracket-based tax engine** in this plan — spec explicitly defers it; architecture supports adding it later via the TaxEngine interface
- **No Rust/Tauri** — spec decision, pure TypeScript stack
- **shadcn/ui** for component primitives (spec says "or equivalent unstyled primitives")
- **Auto-save on blur** for form fields rather than explicit save button — matches the "data persists to SQLite" requirement without a manual save step
- **Simulation in main process** (not worker_threads) per spec — progress via IPC events. If blocking becomes an issue, can move to worker_thread later without changing the interface
- **Historical dataset embedded in code** as a TypeScript constant array, seeded to DB on first run

## Further Considerations

1. **Worker thread for simulation:** The spec says "runs in main process" but also "must never block the renderer." If 1,000 trials take >1s, a Node worker_thread would be needed. Recommend starting in main process and moving to worker_thread if measured latency is problematic — the IPC progress event interface is the same either way.
2. **Damodaran dataset sourcing:** The 97 rows (1928–2024) need to be obtained and embedded. The user likely has this in their existing spreadsheet. For Phase 1 we need a hardcoded copy embedded in the seed file.
3. **UI component library:** shadcn/ui requires a specific Tailwind + Radix setup. An alternative is to use Radix primitives directly with minimal custom CSS. Recommend shadcn/ui for faster development velocity.
