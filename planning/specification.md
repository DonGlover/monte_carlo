# Retirement Monte Carlo Simulator
## Application Specification — Version 1.3

*April 2026*

> A Windows desktop application for retirement scenario planning using Monte Carlo simulation with parametric and historical bootstrap engines.
>
> **Stack:** Electron + React + TypeScript + SQLite (better-sqlite3)

---

## Version History

| Version | Changes |
|---|---|
| v1.4  July 2026 | Two-tier input validation framework added: hard limits (errors prevent save) and soft limits (warnings allow save). Validation rules for 40+ numeric fields with realistic bounds. Dynamic RMD age calculation per SECURE 2.0 based on birth date. Annual raise negatives disallowed. Input validation auto-focus and reset-on-error UX. Section 14 added. |
| v1.3  April 2026 | Per-person RMD start age derived from IRS SECURE 2.0 rules (replaces single global input). `rmd_start_age` column added to persons table. Simulation Assumptions global RMD field removed. Known Model Differences section added. Three decisions log entries added. Section 10 updated to reflect app-complete status. |
| v1.2  April 2026 | Spec backfilled to match current app: (1) Sidebar scenario renaming and simulation run deletion added; (2) Sidebar UI/UX fixes (scrollable, bottom buttons always visible); (3) Results tab run deletion; (4) Minor UI/behavioral adjustments throughout; (5) Spec now reflects all implemented features and current UI. |
| v1.1  March 2026 | Three additions: (1) accounts table replacing flat balance fields on persons, supporting multiple 401k/IRA/brokerage accounts each with individual allocation. (2) Qualified vs non-qualified annuity tax treatment fields on income_streams. (3) Tweakable field annotation pattern for Quick Inputs hover notes. Dataset decision added to decisions log. |
| v1.0  March 2026 | Initial specification. |

---

## 1. Overview

### 1.1 Purpose

The application replaces a complex Excel-based Monte Carlo retirement simulator. It answers one core question: given a household's current assets, income streams, and spending plan, what is the probability that their money lasts through their planning horizon?

The spreadsheet it replaces (MonteCarlo.xlsx, v1.8) contains the full business logic, assumptions, and a Documentation sheet explaining every modeling decision. That documentation should be treated as the authoritative reference for simulation logic during development.

### 1.2 Design Principles

- **Focused:** does one thing excellently. No feature creep.
- **Personal but distributable:** designed for a specific household today, generic enough for anyone to use.
- **Local-first:** all data on disk, no server, no cloud dependency.
- **Extensible:** tax engine is pluggable by design. Bracket-based tax model can be swapped in later without touching the simulation core.
- **Honest history:** every simulation run is permanently recorded with a snapshot of the inputs used.

### 1.3 What This App Deliberately Does Not Do

- Annuity calculation engine (stays in user's spreadsheet; output is entered as an income stream amount)
- Income dashboard / current cashflow tracking (separate tool)
- Side-by-side scenario comparison view (replaced by run history table)
- Multiple historical datasets (Damodaran 1928-2024 is sufficient; parametric engine covers sensitivity testing needs)
- Housing equity modeling
- Estate / legacy planning
- Bracket-based tax modeling in v1.0 (interface is ready; implementation ships later)

---

## 2. Technology Stack

| Layer | Choice and rationale |
|---|---|
| Shell | Electron (latest stable). Windows-first. Packaged with Electron Forge as a .exe installer. |
| Frontend | React 18 + TypeScript. Component library: shadcn/ui or equivalent unstyled primitives. |
| Charting | Recharts. Sufficient for distribution histograms, time-series lines, and percentile fans. |
| State management | React context + useReducer for UI state. No Redux — scope does not warrant it. |
| Data layer | SQLite via better-sqlite3. All reads/writes in the Electron main process. Renderer communicates via IPC. |
| IPC pattern | contextBridge + ipcRenderer/ipcMain. Never expose Node APIs directly to renderer. |
| Build | Electron Forge with Vite plugin for fast HMR during development. |
| Simulation engine | Pure TypeScript. Runs in the main process so it does not block the UI. Progress reported via IPC events every 50 trials. |
| Export | PDF via Electron's built-in printToPDF. CSV via Node fs. |

> **No Rust:** Tauri was evaluated and rejected. The entire stack stays in JavaScript/TypeScript. No Rust knowledge required.

---

## 3. Data Model

All data lives in a single SQLite file on the user's machine. The file path is configurable but defaults to the Electron userData directory.

### 3.1 scenarios

One row per named scenario. All simulation parameters that are not per-person or per-item live here.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | Auto-increment |
| name | TEXT NOT NULL | User-assigned name e.g. 'Base Case' |
| created_at | TEXT | ISO 8601 timestamp |
| updated_at | TEXT | ISO 8601 timestamp |
| household_type | TEXT | 'Single' or 'Couple' |
| current_year | INTEGER | Starting year for projection |
| sim_params | TEXT (JSON) | All simulation assumption fields — see section 4.2 for full structure including tweakable field annotations |
| tax_engine_id | TEXT | 'flat_rate' in v1.0. Future: 'bracket_2026' |
| active_budget_tier | TEXT | 'targeted', 'fallback', or 'lean' |
| notes | TEXT | Optional free-text notes on the scenario |

### 3.2 persons

One or two rows per scenario (slot 1 and slot 2). When household_type is 'Single', only slot 1 exists.

> **v1.1 change:** balance_tax_deferred, balance_roth, and balance_taxable fields removed. Asset balances are now held in the accounts table, which supports multiple accounts per person each with individual allocation.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| scenario_id | INTEGER FK | References scenarios.id |
| slot | INTEGER | 1 or 2 |
| birth_date | TEXT | ISO date. Used to derive all age/year logic. |
| retirement_year | INTEGER | Year employment ends |
| plan_through_year | INTEGER | Model horizon for this person |
| gross_salary | REAL | Current annual gross income |
| annual_raise_pct | REAL | Expected annual raise as decimal |
| glide_path_year | INTEGER | Year reduced income begins (optional) |
| glide_path_amount | REAL | Reduced annual income during glide path |
| contrib_401k_pct | REAL | Employee 401k contribution as % of salary |
| contrib_employer_match_pct | REAL | Employer match rate |
| contrib_employer_match_cap | REAL | Employer match salary cap |
| contrib_ira | REAL | Annual traditional IRA contribution |
| contrib_roth_ira | REAL | Annual Roth IRA contribution |
| contrib_taxable | REAL | Annual taxable brokerage contribution |
| auto_escalation_rate | REAL | Annual increase to contribution % |
| contrib_target_account_id | INTEGER FK | Account to direct 401k contributions into. NULL = first matching account. |
| rmd_start_age | INTEGER | Optional per-person override. NULL = derive from birth_date via IRS SECURE 2.0 rules (see section 12.9). |

> **v1.3 addition.** `rmd_start_age` column added. When NULL the engine resolves the correct age from birth_date automatically; set only when a manual override is needed.

### 3.3 accounts

> **v1.1 addition.** Replaces flat balance fields on persons. One row per account. Each person may have multiple accounts of the same type (e.g. two taxable brokerage accounts at different brokerages with different allocations).

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| person_id | INTEGER FK | References persons.id |
| scenario_id | INTEGER FK | References scenarios.id (denormalized for query convenience) |
| account_type | TEXT NOT NULL | '401k' \| 'ira' \| 'roth_401k' \| 'roth_ira' \| 'taxable' |
| label | TEXT | User-assigned name e.g. 'Fidelity 401k', 'Vanguard IRA' |
| balance | REAL NOT NULL | Current balance |
| equity_alloc_pct | REAL | Per-account equity allocation. NULL = use scenario-level post-retirement default. |
| cost_basis | REAL | Taxable accounts only. Total cost basis for capital gains calculation. |
| sort_order | INTEGER | Withdrawal priority within same account_type group. Lower = drawn first. |

**Account type tax treatment:**

| Type | Tax treatment | RMDs |
|---|---|---|
| 401k | Withdrawals fully taxable as ordinary income | Yes, from IRS-derived RMD start age per person |
| IRA | Withdrawals fully taxable as ordinary income | Yes, from IRS-derived RMD start age per person |
| Roth 401k | Withdrawals tax-free | No (post-2024 rules) |
| Roth IRA | Withdrawals tax-free | No |
| Taxable | Capital gains tax on gain above cost basis | No |

**Allocation override:** Setting `equity_alloc_pct` on an account overrides the scenario-level `post_retirement_equity_alloc` for that account only. Accounts with NULL inherit the scenario default.

**Withdrawal ordering:** Global order across type groups is taxable → tax-deferred (401k + IRA combined) → Roth. Within each type group, accounts are drawn in `sort_order` sequence — lower sort_order is fully depleted before higher is touched.

### 3.4 income_streams

All guaranteed and additional income sources. One row per stream. Handles SS, pension, annuity, and other income uniformly.

> **v1.1 change:** Four annuity-specific fields added to support qualified vs non-qualified tax treatment and exclusion ratio calculation. These fields are NULL for non-annuity stream types.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| scenario_id | INTEGER FK | References scenarios.id |
| person_id | INTEGER FK | References persons.id. NULL for household-level streams. |
| type | TEXT | 'ss' \| 'pension' \| 'annuity' \| 'other' |
| label | TEXT | User-assigned label e.g. 'Don SS', 'Vicki Annuity' |
| amount | REAL | Annual amount in today's dollars |
| start_year | INTEGER | Year payments begin |
| end_year | INTEGER | Year payments end. NULL = forever. |
| has_cola | INTEGER (bool) | 1 if inflation-adjusted |
| cola_effectiveness | REAL | Fraction of CPI that COLA captures (SS default 0.75) |
| survivor_pct | REAL | Annuity survivor benefit fraction (annuity type only) |
| annuity_type | TEXT | Annuity only: 'qualified' \| 'non_qualified' \| 'roth'. NULL for other types. |
| annuity_cost_basis | REAL | Non-qualified only: total premiums paid (used to compute exclusion ratio) |
| annuity_expected_return | REAL | Non-qualified only: IRS-calculated expected total return. If NULL, app calculates from payment × IRS life expectancy table. |
| annuity_basis_recovered | REAL | Running total of tax-free principal already returned. Once fully recovered, 100% of payment becomes taxable. |
| sort_order | INTEGER | Display ordering within the form |

**Annuity tax treatment by type:**

- **qualified:** entire payment taxable as ordinary income (purchased with pre-tax dollars inside a traditional IRA or 401k)
- **non_qualified:** exclusion ratio applies — `cost_basis / expected_return` determines the tax-free fraction of each payment; once basis is fully recovered, 100% is taxable
- **roth:** entire payment tax-free

> The simulation engine pre-calculates the taxable portion of each annuity payment before passing it to the tax engine. The tax engine receives an already-computed taxable amount and never handles exclusion ratio logic itself.

### 3.5 budget_items

Line items in the retirement budget. Supports three spending tiers.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| scenario_id | INTEGER FK | References scenarios.id |
| category | TEXT | 'essentials' \| 'healthcare' \| 'discretionary' \| 'giving' |
| label | TEXT | Line item description e.g. 'Groceries' |
| amount_targeted | REAL | Monthly amount for targeted tier |
| amount_fallback | REAL | Monthly amount for fallback tier |
| amount_lean | REAL | Monthly amount for lean tier |
| notes | TEXT | Optional note per line item |
| sort_order | INTEGER | Drag-to-reorder position |

### 3.6 stock_lots

Vested and unvested RSU/stock lots. One row per lot.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| scenario_id | INTEGER FK | References scenarios.id |
| lot_type | TEXT | 'vested' or 'unvested' |
| acquisition_date | TEXT | For vested lots |
| vest_date | TEXT | For unvested lots |
| shares | REAL | Number of shares |
| cost_basis_per_share | REAL | Vested lots only |
| assumed_price | REAL | Sale/vest price assumption |
| sale_year | INTEGER | Planned liquidation year (vested lots) |
| withholding_pct | REAL | Tax withholding at vest (unvested lots) |
| sell_on_vest | INTEGER (bool) | Unvested: sell immediately at vest? |
| loss_carryforward | REAL | Capital loss carryforward to apply |
| sort_order | INTEGER | Display order |

### 3.7 simulation_runs

One row per simulation execution. Inputs are snapshotted at run time so history remains accurate even if scenario inputs change later.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| scenario_id | INTEGER FK | References scenarios.id |
| ran_at | TEXT | ISO 8601 timestamp |
| engine | TEXT | 'parametric' or 'historical' |
| tax_engine_id | TEXT | Snapshot of tax engine used |
| inputs_snapshot | TEXT (JSON) | Full snapshot of all inputs at run time |
| trial_count | INTEGER | Number of trials run |
| success_rate | REAL | Fraction of trials that did not deplete |
| median_balance | REAL | Median ending balance |
| p10_balance | REAL | 10th percentile ending balance |
| p25_balance | REAL | 25th percentile ending balance |
| p75_balance | REAL | 75th percentile ending balance |
| p90_balance | REAL | 90th percentile ending balance |
| mean_balance | REAL | Average ending balance |
| min_balance | REAL | Minimum ending balance |
| max_balance | REAL | Maximum ending balance |
| failure_count | INTEGER | Number of depleted trials |
| median_depletion_year | TEXT | Median year of depletion among failed trials |
| note | TEXT | Optional user label for this run |

### 3.8 trial_results

One row per individual trial. Used for distribution charts.

| Column | Type | Notes |
|---|---|---|
| id | INTEGER PRIMARY KEY | |
| run_id | INTEGER FK | References simulation_runs.id |
| trial_num | INTEGER | Trial index 0-based |
| final_balance | REAL | Portfolio balance at end of horizon |
| depleted | INTEGER (bool) | 1 if portfolio reached zero |
| depletion_year | INTEGER | Year depletion occurred. NULL if never. |

### 3.9 historical_data

Static reference table. Loaded once at first run from the embedded Damodaran dataset (1928-2024). Never modified by the application.

| Column | Type | Notes |
|---|---|---|
| year | INTEGER PRIMARY KEY | Calendar year |
| equity_return | REAL | S&P 500 annual return |
| bond_return | REAL | 10-year T-Bond annual return |
| cpi | REAL | CPI annual inflation |

---

## 4. Simulation Engine

The simulation engine is pure TypeScript and runs in the Electron main process. It must never block the renderer. Progress is reported via IPC events every 50 trials.

### 4.1 Two Engines

| Engine | Description |
|---|---|
| Parametric | Draws random annual returns from a normal distribution using configurable mean and standard deviation for equities and bonds. Inflation drawn from a normal distribution. Primary engine for most users. |
| Historical Bootstrap | Samples real sequences from historical_data in blocks (default 5 years) to preserve autocorrelation. Each trial stitches together enough blocks to cover the full planning horizon. Inflation uses bootstrapped CPI path plus configurable healthcare premium (default +2.5%). |

Both engines produce identical output shapes. The Results screen displays them side by side in a summary comparison table.

### 4.2 Simulation Parameters and Tweakable Field Annotations

All simulation parameters are stored in `scenarios.sim_params` as a JSON object. Parameters that appear in the Quick Inputs panel on the Results tab use an annotated object structure so the user can attach a hover-visible justification note to each value.

> **v1.1 change:** Tweakable fields use an annotated object structure `{ value, note }` instead of a plain scalar. The note is optional and displayed as a hover tooltip on the info icon next to the field. Fields not exposed in Quick Inputs remain plain scalars.

#### Annotated field type

```typescript
// Tweakable field — shown in Quick Inputs panel with hover note
type Annotated<T> = { value: T; note: string | null };
```

#### Example sim_params JSON structure

```json
{
  // Tweakable — Quick Inputs panel, Market Returns section
  "equity_mean":        { "value": 0.07,  "note": "Vanguard 10-yr forward, Mar 2026" },
  "equity_stddev":      { "value": 0.15,  "note": null },
  "bond_mean":          { "value": 0.035, "note": "Current 10Y yield as of Mar 2026" },
  "bond_stddev":        { "value": 0.06,  "note": null },

  // Tweakable — Quick Inputs panel, Inflation section
  "inflation_mean":              { "value": 0.035, "note": null },
  "inflation_stddev":            { "value": 0.015, "note": null },
  "healthcare_inflation_rate":   { "value": 0.065, "note": null },
  "healthcare_premium":          { "value": 0.025, "note": null },
  "ss_cola_effectiveness":       { "value": 0.75,  "note": "CPI-W historically understates retiree costs" },

  // Tweakable — Quick Inputs panel, Tax & Spending section
  "effective_income_tax_rate":   { "value": 0.16,  "note": "Per CPA estimate, revisit annually" },
  "spending_flexibility_pct":    { "value": 0.15,  "note": null },
  "healthcare_premium_vs_cpi":   { "value": 0.025, "note": null },
  "cash_reserve_enabled":        { "value": true,  "note": null },
  "cash_reserve_rate":           { "value": 0.02,  "note": null },
  "starting_cash_reserve":       { "value": 0,     "note": null },

  // Plain scalars — not exposed in Quick Inputs, no annotation needed
  "pre_retirement_equity_alloc":  0.80,
  "post_retirement_equity_alloc": 0.60,
  "withdrawal_order":             "taxable,tax_deferred,roth",
  "rmd_start_age":                73,   // fallback only — used when person has no birth_date
  "standard_deduction":           35500,
  "ss_taxable_fraction":          0.85,
  "pension_taxable_fraction":     1.0,
  "annuity_taxable_fraction":     1.0,
  "capital_gains_rate":           0.15,
  "state_income_tax_rate":        0.0,
  "spending_phasedown_year":      null,
  "spending_phasedown_pct":       0.0,
  "trial_count":                  1000,
  "bootstrap_block_length":       5,
  "random_seed":                  null,
  "inflation_source_historical":  "historical"
}
```

#### Quick Inputs panel fields (all annotated)

| Section | Fields |
|---|---|
| Market Returns | equity_mean, equity_stddev, bond_mean, bond_stddev |
| Inflation | inflation_mean, inflation_stddev, healthcare_inflation_rate, ss_cola_effectiveness |
| Tax & Spending | effective_income_tax_rate, spending_flexibility_pct, healthcare_premium_vs_cpi, cash_reserve_enabled, cash_reserve_rate, starting_cash_reserve |
| Budget scenario | active_budget_tier (on the scenario record — annotated via the budget tier selector UI) |

#### TweakableField UI component

A reusable React component wrapping any Quick Inputs field. Renders the input control plus a small info icon to the right.

- **Note is null or empty:** icon rendered at very low opacity (~20%), does not draw attention
- **Note exists:** icon fully visible. Hovering (or clicking on touch) shows note in a tooltip above the field
- **Editing:** clicking the icon opens a small inline popover with a textarea. Saves on blur or Enter
- **Props:** `value`, `note`, `onChange(value)`, `onNoteChange(note)`, render prop for the actual input control

> The `Annotated<T>` structure is captured inside `inputs_snapshot` at run time, so run history carries the note that was active when the run was executed.

### 4.3 Tax Engine Interface

The tax engine is a TypeScript interface with a single method. The simulation engine never contains tax logic itself.

```typescript
interface TaxEngine {
  calculate(inputs: TaxInputs): TaxResult;
}

interface TaxInputs {
  grossIncome: number;
  ssIncome: number;
  pensionIncome: number;
  annuityTaxablePortion: number;  // pre-calculated by simulation engine
  rmds: number;
  standardDeduction: number;
  taxableGains: number;
  year: number;
  inflationIndex: number;
}

interface TaxResult {
  taxOwed: number;
  effectiveRate: number;
}
```

| Class | Description |
|---|---|
| FlatRateTaxEngine | v1.0 implementation. Returns `effectiveIncomeTaxRate × (grossIncome − standardDeduction)`. Ignores bracket logic. |
| BracketTaxEngine | Future implementation. Full 2026 bracket model with SS provisional income rules, RMD stacking, and Roth conversion opportunity detection. |

> **Adding a new tax engine:** implement the `TaxEngine` interface in a new file, register it in the engine factory (a switch on `tax_engine_id`), add it to the dropdown in the Simulation Assumptions section. No other code changes required.

---

## 5. Application Structure

### 5.1 Main Process Responsibilities

- SQLite database lifecycle (open, migrate, close)
- All database reads and writes via ipcMain handlers
- Simulation engine execution in main process worker thread
- File system operations (export PDF, export CSV, backup database)
- Application reset: archive to timestamped backup, wipe to empty schema

### 5.2 Renderer Process Responsibilities

- All React UI rendering
- Form state management
- Chart rendering via Recharts
- Communication with main process exclusively via contextBridge (never direct Node access)

### 5.3 IPC API Surface

| Channel | Description |
|---|---|
| scenario:list | Returns all scenarios with id, name, last run date, last success rate |
| scenario:get | Returns full scenario including persons, accounts, income_streams, budget_items, stock_lots |
| scenario:create | Creates scenario with defaults. Returns new id. |
| scenario:update | Updates scenario fields. Returns updated scenario. |
| scenario:delete | Deletes scenario and all child records. |
| scenario:duplicate | Deep clone with new name. Run history not copied. Returns new id. |
| person:upsert | Create or update a person for a given scenario/slot. |
| account:list | Returns all accounts for a scenario. |
| account:upsert | Create or update an account. |
| account:delete | Delete an account by id. |
| account:reorder | Update sort_order for a list of account ids. |
| income_stream:list | Returns all income streams for a scenario. |
| income_stream:upsert | Create or update an income stream. |
| income_stream:delete | Delete an income stream. |
| income_stream:reorder | Update sort_order for a list of ids. |
| budget_item:list | Returns all budget items for a scenario. |
| budget_item:upsert | Create or update a budget item. |
| budget_item:delete | Delete a budget item. |
| budget_item:reorder | Update sort_order for a list of ids. |
| stock_lot:list | Returns all stock lots for a scenario. |
| stock_lot:upsert | Create or update a stock lot. |
| stock_lot:delete | Delete a stock lot. |
| simulation:run | Runs simulation. Streams progress events. Returns run id. |
| simulation:runs | Returns run history for a scenario. |
| simulation:trials | Returns trial_results for a given run id. |
| export:pdf | Renders results to PDF and saves to user-chosen path. |
| export:csv | Exports trial results to CSV. |
| app:import_xlsx | Reads MonteCarlo.xlsx, returns pre-populated scenario object for confirmation before saving. |
| app:reset | Archives current DB to timestamped backup, wipes to empty schema. |

---

## 6. UI Screens

### 6.1 Application Shell

A two-panel layout: fixed left sidebar (~240px) and main content area. No top navigation bar.

**Sidebar contents (top to bottom):**
- App name / logo
- Scenario list: one card per scenario showing name, last run date, last success rate badge. Active scenario highlighted. Right-click context menu for Duplicate, Rename, Delete.
- Scenario renaming: inline edit on card (Enter/Escape/blur to confirm/cancel).
- + New Scenario button (always visible at bottom)
- Divider
- Import from File button (opens ImportModal for JSON import)
- Reset Application (styled in muted red, always visible at bottom)
- Sidebar is scrollable; bottom buttons are always visible and never clipped.

### 6.2 Scenario View

Five tabs per scenario: Inputs, Budget, Stocks, Results, Run.

#### Tab: Inputs

- **Household section:** household type toggle (Single/Couple), current year. Switching to Single removes Person 2 from the DOM entirely and deletes the slot-2 person record on save.
- **Person section** (repeated per person if Couple): birth date, retirement year, plan-through year, salary, raise rate, glide-path fields, contribution rates, contrib_target_account_id selector.
- **Accounts sub-section** (per person): dynamic list of account cards. Each card shows account type badge, label, balance, equity allocation override (or 'default' if null), cost basis (taxable only), sort order handle, delete button. Add account button. Multiple accounts of the same type are allowed.
- **Income streams sub-section** (per person): dynamic list of income stream cards by type (SS, Pension, Annuity, Other). Annuity cards show additional fields: annuity_type selector (Qualified / Non-Qualified / Roth), cost basis (non-qualified only), expected return (non-qualified, optional — calculated from IRS table if omitted), basis recovered (read-only running total). Survivor % and COLA toggle on all annuity types.
- **Simulation Assumptions section** (household-level): market return inputs, inflation inputs, allocation fields, tax engine selector dropdown, cash reserve settings, withdrawal order, trial count, bootstrap block length, random seed.
- **Person section** includes an optional `rmd_start_age` override field per person. Leave blank to use the IRS-derived default (see section 12.9).
- **Income Preview table** (bottom of Inputs): read-only projected guaranteed income by year derived from income_streams. Updates live as fields change. Sanity-check equivalent of the income dashboard spreadsheet.

#### Tab: Budget

- Dynamic line-item editor grouped by category (Essentials, Healthcare, Discretionary, Giving)
- Three amount columns: Targeted, Fallback, Lean. Active tier highlighted.
- Active tier selector at top. Changing it updates `scenarios.active_budget_tier` and re-derives the base spending input used by the simulation.
- Add item per category. Drag to reorder. Delete button per item.
- All amounts entered and displayed as **monthly** values. DB stores monthly. Simulation multiplies by 12 internally to derive annual spending.
- Category subtotals (monthly) and grand total rows: monthly total (bold) + annual total (grey italic, = monthly × 12).

#### Tab: Stocks

- Vested lots table: acquisition date, shares, cost basis/share, assumed sale price, sale year, term (auto-derived), loss carryforward. Computed columns: gross proceeds, gain, tax, net proceeds (read-only).
- Unvested vest schedule table: vest date, gross shares, assumed price, gross value, withholding %, net cash, year (P1 age), sell-on-vest toggle.
- Add/remove rows via buttons. Totals row per section.

#### Tab: Results

- **Run history table:** timestamp, engine, trial count, success rate, median balance, note. Rows are permanent. Each run row has a delete button to remove the run and its trial results.
- **Latest run detail:** success rate prominently displayed with color indicator (green ≥ 95%, amber 85–95%, red < 85%).
- **Summary statistics table:** both engines side by side — median, 10th, 25th, 75th, 90th percentiles, average, min, max.
- **Quick Inputs panel:** the ~15 tweakable fields as TweakableField components with hover note tooltips. Changes here update sim_params and are ready for the next run without navigating to the Inputs tab.
- **Outcome distribution chart:** histogram of ending balances, parametric and historical as two series.
- **Failure timing chart:** depleted trials by 3-year age range.

#### Tab: Run

- Run button with optional note field. Engine selector (parametric / historical). Progress bar during simulation.
- Time-series chart after run: invested portfolio, cash reserve, total fixed income, total spending plotted by age.
- Redraw button: new random single-run path without re-running the full simulation.
- Export buttons: PDF summary, CSV of full trial results.

---

## 7. Scenario Management


### 7.1 Creating a New Scenario

Clicking + New Scenario opens a modal asking for a name. New scenario created with sensible defaults (Single, current year, flat-rate tax engine, 1,000 trials). User lands on Inputs tab. Button is always visible at the bottom of the sidebar.

### 7.2 Duplicating, Renaming, and Deleting a Scenario

Right-clicking a sidebar card opens a context menu with Duplicate, Rename, and Delete options:
- **Duplicate:** Deep copy of the scenario including all persons, accounts, income_streams, budget_items, and stock_lots. New name suffixed '(copy)'. Run history is not copied.
- **Rename:** Inline edit of the scenario name directly on the card. Confirm with Enter/blur, cancel with Escape.
- **Delete:** Confirmation modal. Deletes scenario and all child records (cascade).

### 7.3 Run History and Deletion

Every simulation run appends a row to simulation_runs and one row per trial to trial_results. Runs are never automatically deleted unless the user deletes them from the Results tab run history table (delete button per run). The `inputs_snapshot` JSON column captures a complete copy of all inputs at the moment of the run, including the full accounts list and all annotated sim_params values.

### 7.4 Reset Application

A destructive operation with three safeguards:

1. User clicks Reset Application in the sidebar (always visible at the bottom).
2. Modal explains all data will be permanently deleted. User must type **RESET** to confirm.
3. Before wiping, the application archives the current database to a timestamped file (e.g. `monte-carlo-backup-2026-03-30.db`) in the same directory. The backup path is shown in a success message.

After reset: database wiped to empty schema. App shows empty state with prompt to create a new scenario or import from file.

> **New user experience:** a person receiving this app fresh will see an empty state. They can create a new blank scenario or use Import from File to pre-populate from an existing scenario-import.json file.

---

## 8. Import from Spreadsheet

Reads a MonteCarlo.xlsx file and creates a pre-populated scenario. Not a sync feature — runs once, spreadsheet not referenced afterward.

### 8.1 Import Flow

1. User clicks Import from Spreadsheet in the sidebar.
2. File picker opens filtered to .xlsx.
3. Main process reads the file using SheetJS (xlsx package).
4. Preview modal shows key extracted values: household type, persons, current balances, income streams found, budget total, stock lot count.
5. User confirms. Scenario named 'Imported [date]' created. User lands on Inputs tab to review and adjust.

### 8.2 Fields to Extract

| Source | Mapping |
|---|---|
| Inputs sheet — sections 1.1–1.11 | Household type, birth dates, retirement years, salaries, contribution rates. Starting balances mapped to accounts: tax-deferred balance → one '401k' account, Roth balance → one 'roth_ira' account, taxable balance → one 'taxable' account. All with NULL equity_alloc_pct. User splits and labels these after import. |
| Income streams | SS, pension, annuity data mapped to income_streams rows. annuity_type defaults to 'qualified' on import — user should review and correct. |
| retirement_budget sheet | All line items with category, label, and all three tier amounts. |
| Stock Schedule sheet | Vested lots and unvested vest schedule rows. |
| Historical Data sheet | 1928-2024 dataset into historical_data if not already populated. |

> **After import:** the import creates one account per balance type as a starting point. The user should split these into individual accounts (e.g. separate Fidelity 401k from Vanguard IRA), set labels, adjust allocations, and set sort_order to reflect desired withdrawal sequence.

> **Partial import:** if a field cannot be parsed, the import continues and the field is left at its default value. A summary of skipped fields is shown after import.

---

## 9. Export

### 9.1 PDF Summary Report

Uses Electron's `window.webContents.printToPDF()` on a print-optimized view. Report includes:

- Scenario name, run date, engine used
- Summary statistics table (both engines)
- Outcome distribution chart
- Failure timing chart
- Key inputs summary (spending, SS start dates, equity allocation, trial count)

### 9.2 CSV Export

Exports trial_results for a selected run. Columns: trial_num, final_balance, depleted, depletion_year. One row per trial.

---

## 10. Build Status

The application is complete. All phases described in earlier versions of this spec have been implemented and validated against the MonteCarlo.xlsx reference spreadsheet.

> This section previously listed a recommended build order. That content is preserved in git history (v1.2 and earlier) but is no longer maintained here.

---

## 11. Key Design Decisions Log

| Decision | Rationale |
|---|---|
| No Rust / Tauri | Tauri evaluated and rejected. Entire stack is JavaScript/TypeScript for simplicity and ecosystem breadth. |
| Local-only, no cloud | 1–5 users, Windows machines, data sensitivity. SQLite on disk is the right call. No server, no auth, no sync. |
| No side-by-side scenario comparison | Replaced by run history table. Reduces information overload. Can be added later if genuinely missed. |
| Income dashboard excluded | Separate tool. Annuity calculation engine too specific to generalize. One number (the payout amount) crosses over manually. |
| Pluggable tax engine | Interface designed in v1.0 so flat-rate model can be swapped for bracket model later without touching simulation logic. |
| Inputs snapshot on each run | Run history is only trustworthy if inputs used for that run are preserved. Snapshot column ensures accuracy even after inputs change. |
| Reset archives before wiping | A new user needs a clean database. An existing user should not lose data accidentally. Archive-then-wipe satisfies both. |
| Simulation in main process | Keeps heavy computation off the renderer thread. Progress reported via IPC events. |
| Dynamic collections for all multiples | Budget items, income streams, accounts, stock lots are all database rows. Add/remove/reorder without code changes. |
| Multiple accounts per person | Supports real-world portfolio structure: different institutions, different allocations, correct per-type RMD and tax treatment. Withdrawal sequencing within type groups controlled by sort_order. |
| Qualified vs non-qualified annuities | Exclusion ratio pre-calculated by simulation engine per year, passed as taxable portion to tax engine. Tax engine never handles annuity math. |
| Tweakable field annotations as hover tooltips | Notes on Quick Inputs fields hidden by default, revealed on hover. Keeps UI clean while preserving justification context. |
| Annotated\<T\> JSON structure | `{ value, note }` object keeps annotation co-located with the value in the snapshot, so run history carries the note active at run time. |
| Single historical dataset (Damodaran 1928–2024) | Multiple datasets evaluated and rejected. Damodaran is the gold standard for this analysis (97 years, all major regimes). The parametric engine's tweakable mean and standard deviation provide more controlled sensitivity testing than dataset switching would. Architecture does not preclude adding a dataset_id column in a future version if needed. |
| RAND() correlation across accounts | The original spreadsheet draws a single random equity return and applies it to every account in a given year, meaning all accounts are perfectly correlated. The TypeScript engine preserves this behaviour. Drawing independent returns per account would be statistically defensible but would diverge from the validated spreadsheet model without a clear improvement in accuracy. |
| Healthcare year-0 compounding | The healthcare_inflation_rate is applied starting in year 0 (the first simulation year), not year 1. This matches the spreadsheet: the premium entered by the user represents the prior-year rate and the first projection year already applies one year of medical inflation. Changing this would shift every healthcare spending value one year and break spreadsheet parity. |
| Per-person RMD age from IRS SECURE 2.0 rules | The original model used a single global rmd_start_age. SECURE 2.0 mandates different ages based on birth year, and the two persons in the reference scenario straddle the 1959/1960 boundary (ages 73 vs 75). A single global value is systematically wrong for multi-person households with mixed birth years. The per-person derivation is the only correct long-term approach; a manual override per person is retained for edge cases. |

---

## 12. Calculation Reference

This section specifies every formula that is non-obvious, has a known failure mode if implemented naively, or was explicitly designed in the original spreadsheet for a specific reason. A developer should implement these exactly as written. Deviations will produce results that look plausible but are wrong.

Notation used throughout:
- `t` = current simulation year (integer index, 0 = first year of projection)
- `J[t]` = cumulative inflation index at year t (J[0] = 1 + inflation_rate[0], grows each year)
- `B[t]` = portfolio balance at start of year t
- All rates are decimals (0.07 = 7%)

---

### 12.1 Cumulative Inflation Index

The inflation index is the foundation for all inflation-adjusted calculations. It compounds year over year from the simulation start.

```
J[0] = 1 + inflation_rate[0]
J[t] = J[t-1] × (1 + inflation_rate[t])
```

Where `inflation_rate[t]` is the randomly drawn (parametric) or bootstrapped (historical) CPI rate for year t.

**Why J[0] ≠ 1.0:** Setting J[0] = 1.0 means the first year’s inflation is never compounded into the index, causing all inflation-adjusted values to lag one year. This was the root cause of a NaN cascade during validation: SS COLA, spending, and standard deduction all divided by J[t_start] which was 1.0 instead of the drawn rate, producing off-by-one errors that cascaded into depletion miscalculations. The correct initialization applies the first year’s inflation immediately.

---

### 12.2 SS COLA with Effectiveness Dampening

Social Security benefits grow with inflation, but only at a fraction of the actual CPI due to the CPI-W vs retiree spending basket divergence. This is modeled via the `ss_cola_effectiveness` parameter (default 0.75).

Let `t_start` = the year SS payments begin, `J[t_start]` = the inflation index at that year.

```
ss_benefit[t] = ss_benefit_base × (J[t] / J[t_start]) ^ ss_cola_effectiveness
```

**Key points:**
- The exponent is applied to the **cumulative ratio**, not to the annual rate. This is geometrically correct.
- `ss_benefit_base` is the annual benefit in today's dollars as entered by the user (from SSA statement). It is NOT inflated between now and `t_start` — the SSA statement already reflects the benefit at claimed age.
- At `ss_cola_effectiveness = 1.0` this reduces to `ss_benefit_base × (J[t] / J[t_start])`, which is perfect COLA tracking.
- At `ss_cola_effectiveness = 0.75` over 25 years, purchasing power is roughly 20-25% lower than at 1.0.
- The formula is identical for both the parametric and historical engines.

**Common mistake:** applying `ss_cola_effectiveness` as a multiplier on the annual inflation rate rather than as an exponent on the cumulative ratio. That produces a linear rather than geometric dampening effect and is wrong.

---

### 12.3 Pension and Annuity COLA

Pensions and annuities with COLA enabled use the same index-ratio approach as SS, but with `cola_effectiveness = 1.0` (full COLA) unless specified otherwise. Pensions and annuities without COLA are flat nominal amounts — no inflation adjustment at all.

```
// With COLA
benefit[t] = benefit_base × (J[t] / J[t_start])

// Without COLA
benefit[t] = benefit_base  (constant every year)
```

---

### 12.4 Non-Qualified Annuity Exclusion Ratio

For non-qualified annuities (purchased with after-tax dollars), only the earnings portion of each payment is taxable. The principal returns tax-free via the exclusion ratio until the full cost basis has been recovered.

```
exclusion_ratio = annuity_cost_basis / annuity_expected_return
tax_free_portion[t] = annual_payment[t] × exclusion_ratio
taxable_portion[t] = annual_payment[t] × (1 - exclusion_ratio)
```

Each year, the recovered basis accumulates:
```
annuity_basis_recovered += tax_free_portion[t]
```

Once the cost basis is fully recovered:
```
if annuity_basis_recovered >= annuity_cost_basis:
    taxable_portion[t] = annual_payment[t]   // 100% taxable from this point forward
    tax_free_portion[t] = 0
```

**If `annuity_expected_return` is null:** calculate it as:
```
annuity_expected_return = annual_payment × irs_life_expectancy_months(age_at_start)
```
Where `irs_life_expectancy_months` looks up the expected number of months from the IRS annuity tables (Publication 939, Table V for a single life).

**Tax engine receives:** `taxable_portion[t]` only. The tax engine never sees the exclusion ratio or cost basis.

---

### 12.5 Spending Flexibility Trigger

Base spending is reduced in years following a bad market year. The trigger is lagged, non-compounding, and applies to base spending only (never healthcare).

```
real_return[t] = blended_portfolio_return[t] - inflation_rate[t]

if real_return[t-1] < 0:
    effective_base_spending[t] = base_spending[t] × (1 - spending_flexibility_pct)
else:
    effective_base_spending[t] = base_spending[t]
```

**Rules:**
- **Lagged:** checks `real_return[t-1]`, not `real_return[t]`. You don't know the year was bad until it's over.
- **Non-compounding:** two consecutive bad years do NOT stack to `(1 - pct)^2`. Each year independently checks the prior year only.
- **Snaps back immediately:** as soon as the prior year's real return is non-negative, spending returns to 100%.
- **Base spending only:** `healthcare_cost[t]` is unaffected regardless of market conditions.
- At `t = 0` (first year), there is no prior year — no reduction applies.

---

### 12.6 Base Spending with Phase-Down

Base spending grows with inflation and optionally steps down permanently at a configured age.

```
// Before phase-down year
base_spending[t] = base_spending_initial × J[t]

// At and after phase-down year
base_spending[t] = base_spending_initial × J[t] × (1 - spending_phasedown_pct)
```

The spending flexibility reduction (section 12.5) is applied on top of this after the phase-down is factored in.

Total spending in year t:
```
total_spending[t] = effective_base_spending[t] + healthcare_cost[t]
```

Spending is zeroed for years beyond the planning horizon:
```
if year[t] > max(p1_plan_through_year, p2_plan_through_year):
    total_spending[t] = 0
    healthcare_cost[t] = 0
```

---

### 12.7 Healthcare Cost

Healthcare compounds independently from general inflation using its own rate. In the parametric engine it uses an absolute rate; in the historical engine it uses the bootstrapped CPI path plus a premium.

```
// Parametric engine
healthcare_cost[t] = healthcare_cost_initial × (1 + healthcare_inflation_rate) ^ years_since_start

// Historical engine
healthcare_cost[t] = healthcare_cost_initial × J[t] × (1 + healthcare_premium) ^ years_since_start
```

Where `years_since_start` is the number of years since healthcare costs began (typically retirement year).

**Why separate rates:** healthcare has historically inflated 1.5–3 percentage points faster than general CPI. Modeling it identically to general spending materially understates retirement healthcare risk over a 25-year horizon.

---

### 12.8 Standard Deduction Inflation Indexing

The standard deduction grows with simulated inflation, not at a fixed dollar step.

```
standard_deduction[t] = standard_deduction_base × J[t]
```

Where `standard_deduction_base` is the 2026 value entered on the Inputs sheet (default $35,500 for MFJ age 65+).

---

### 12.9 RMD Calculation

Required Minimum Distributions apply to 401k and traditional IRA accounts. The RMD start age is **determined per person** based on the IRS SECURE 2.0 Act rules:

| Birth year | RMD start age |
|---|---|
| Before 1951 | 72 |
| 1951–1959 | 73 |
| 1960 and later | 75 |

Each person may also have a manual `rmd_start_age` override stored in the `persons` table. If set, it takes precedence over the IRS-derived value. If no birth date is available, the global `sim_params.rmd_start_age` is used as a fallback (default: 73).

RMDs are calculated per account using the account owner's RMD start age and summed.

```
for each tax-deferred account a (owner: person p):
    rmd_start_age[p] = override ?? irs_rmd_start_age(birth_year[p]) ?? sim_params.rmd_start_age
    if age[p][t] >= rmd_start_age[p]:
        rmd[a][t] = balance_start_of_year[a][t] / irs_distribution_period(age[p][t])
    else:
        rmd[a][t] = 0

total_rmd[t] = sum of rmd[a][t] across all tax-deferred accounts
```

The IRS distribution period comes from the **Uniform Lifetime Table** (IRS Publication 590-B). This table must be embedded in the application as a lookup by age. Key values:

| Age | Distribution Period |
|---|---|
| 73 | 26.5 |
| 74 | 25.5 |
| 75 | 24.6 |
| 76 | 23.7 |
| 77 | 22.9 |
| 78 | 22.0 |
| 79 | 21.1 |
| 80 | 20.2 |
| 85 | 16.0 |
| 90 | 12.2 |
| 95 | 8.9 |

*(Full table from age 72 to 120 must be embedded — these are representative values only.)*

**RMD as a floor on withdrawals:** if the portfolio gap requires less than the total RMD, the full RMD still occurs. The excess above the spending need is deposited to the cash reserve (if enabled) or treated as taxable income with no corresponding spending draw.

```
actual_tax_deferred_withdrawal[t] = max(portfolio_gap_from_tax_deferred[t], total_rmd[t])
rmd_excess[t] = max(actual_tax_deferred_withdrawal[t] - portfolio_gap_from_tax_deferred[t], 0)
// rmd_excess flows to cash reserve if enabled
```

---

### 12.10 Tax Gross-Up on Withdrawals

When the portfolio must cover a spending gap, withdrawals from tax-deferred accounts must be grossed up to cover the tax owed on those withdrawals. The gross-up applies only to the portion of the gap not already covered by taxable-account withdrawals.

**Taxable accounts:** the engine assumes 100% of the taxable withdrawal is gain (conservative simplification; avoids tracking per-lot basis mid-trial). The full withdrawal amount is subject to capital gains tax, which is deducted from the proceeds — no gross-up is needed since the tax is a known fixed deduction, not a fraction of the target.

```
// Step 1: draw from taxable accounts first (in sort_order)
taxable_proceeds[t] = taxable_withdrawal[t] × (1 - capital_gains_rate)
remaining_gap[t] = portfolio_gap[t] - taxable_proceeds[t]
```

**Tax-deferred accounts:** the remaining gap after taxable is grossed up because every dollar withdrawn is ordinary income and must cover both the spending need and its own tax.

```
// Step 2: gross up remaining gap for tax-deferred withdrawal
if remaining_gap[t] > 0:
    gross_tax_deferred_withdrawal[t] = remaining_gap[t] / (1 - effective_income_tax_rate)
else:
    gross_tax_deferred_withdrawal[t] = 0
```

**Roth accounts:** no gross-up. Withdrawals are tax-free; proceeds equal the withdrawal amount.

**Known simplification:** the 100% gain assumption on taxable accounts overstates capital gains tax when significant unrealised basis exists. The per-account `cost_basis` field is stored and available for a future refinement; the conservative assumption was chosen to match the original spreadsheet behaviour.

---

### 12.11 Cash Reserve Accumulation and Drawdown

The cash reserve accumulates surplus guaranteed income and is drawn down before the invested portfolio is touched.

**Year 1 (first simulation year):**
```
surplus[0] = fixed_income[0] - total_spending[0] - taxes_on_guaranteed_income[0]
cash_reserve[0] = max(starting_cash_reserve + surplus[0], 0)
```

**Subsequent years:**
```
cash_reserve_with_return[t] = cash_reserve[t-1] × (1 + cash_reserve_rate)
surplus[t] = fixed_income[t] - total_spending[t] - taxes_on_guaranteed_income[t]

if surplus[t] >= 0:
    cash_reserve[t] = cash_reserve_with_return[t] + surplus[t]
    portfolio_gap[t] = 0
else:
    available = cash_reserve_with_return[t]
    deficit = abs(surplus[t])
    cash_reserve[t] = max(available - deficit, 0)
    portfolio_gap[t] = max(deficit - available, 0)
```

**When cash reserve is disabled** (`cash_reserve_enabled = false`):
```
cash_reserve[t] = 0  (always)
portfolio_gap[t] = max(total_spending[t] + taxes - fixed_income[t], 0)
```

**Note:** cash reserve interest is not taxed in this model. This is a known simplification documented in the original spreadsheet. It becomes more significant with large pre-funded starting balances.

---

### 12.12 Per-Account Return and Portfolio Blended Return

Each account earns returns based on its own equity allocation, which may differ from the scenario default.

```
equity_alloc[a] = account.equity_alloc_pct ?? scenario.post_retirement_equity_alloc

account_return[a][t] = equity_alloc[a] × equity_return[t]
                     + (1 - equity_alloc[a]) × bond_return[t]

account_balance_end[a][t] = account_balance_start[a][t] × (1 + account_return[a][t])
                           - withdrawal[a][t]
                           + contribution[a][t]
```

Portfolio-level blended return (for reporting and spending flexibility trigger):
```
total_balance[t] = sum of account_balance_start[a][t] across all invested accounts

blended_return[t] = sum of (account_balance_start[a][t] × account_return[a][t]) / total_balance[t]
```

**Pre-retirement allocation:** before retirement year, all accounts use `pre_retirement_equity_alloc` regardless of any per-account override. The override only applies post-retirement.

---

### 12.13 Historical Bootstrap Block Construction

Each trial in the historical engine is constructed by stitching together randomly sampled blocks of historical returns until the trial covers the full planning horizon.

```
horizon_years = plan_end_year - current_year + 1
blocks_needed = ceil(horizon_years / bootstrap_block_length)

for each block b in 0..blocks_needed:
    max_start = len(historical_data) - bootstrap_block_length
    start_index = random_integer(0, max_start)  // inclusive
    block[b] = historical_data[start_index : start_index + bootstrap_block_length]

trial_returns = flatten(blocks)[0 : horizon_years]  // truncate to exact length needed
```

**Key constraint:** `start_index` must be bounded by `max_start = total_years - block_length` to prevent the block from running off the end of the dataset. With 97 years of data and a block length of 5, `max_start = 92`, giving 93 possible starting positions (indices 0–92).

**Inflation source:** when `inflation_source_historical = 'historical'`, the CPI column from the bootstrapped blocks is used directly as the inflation path for that trial. When `'parametric'`, inflation is drawn independently from the parametric normal distribution even in the historical engine.

---

### 12.14 Withdrawal Sequencing

Withdrawals to cover the portfolio gap follow a defined sequence across account type groups, then within each group by sort_order.

```
remaining_gap = portfolio_gap[t]

// Step 1: Taxable accounts (in sort_order)
for each taxable account a (sorted by sort_order ascending):
    withdrawal[a] = min(account_balance[a], remaining_gap_grossed_up_for_gains)
    remaining_gap -= net_withdrawal[a]
    if remaining_gap <= 0: break

// Step 2: Tax-deferred accounts (401k and IRA, in sort_order)
// Apply RMD floor first (section 12.9)
for each tax-deferred account a (sorted by sort_order ascending):
    withdrawal[a] = min(account_balance[a], max(remaining_gap_grossed_up, rmd[a]))
    remaining_gap -= net_withdrawal[a]
    if remaining_gap <= 0: break

// Step 3: Roth accounts (in sort_order)
for each Roth account a (sorted by sort_order ascending):
    withdrawal[a] = min(account_balance[a], remaining_gap)
    remaining_gap -= withdrawal[a]
    if remaining_gap <= 0: break
```

**Depletion:** if `remaining_gap > 0` after all accounts are exhausted, the trial is marked depleted (`depleted = true`, `depletion_year = current_year + t`).

**Success definition:** the total portfolio — all invested accounts plus cash reserve — is never fully exhausted during the planning horizon.

---

### 12.15 Pre-Retirement Contribution Routing

During working years, contributions are added to the appropriate accounts before investment returns are applied.

```
// 401k contributions
employee_contrib = gross_salary × contrib_401k_pct × (1 + auto_escalation_rate) ^ years_working
employer_contrib = min(gross_salary × contrib_employer_match_pct,
                       gross_salary × contrib_employer_match_cap)
total_401k = employee_contrib + employer_contrib
// Deposited to contrib_target_account_id (or first 401k account if null)

// IRA contributions
// Deposited to first IRA account of the specified type

// Taxable brokerage contributions
// Deposited to first taxable account (or split evenly if multiple — implementation choice)
```

Contributions stop at `retirement_year`. Glide-path income (if configured) does not trigger contributions.

---

## 13. Known Model Differences and Validation

This section documents deliberate divergences between the TypeScript engine and the MonteCarlo.xlsx spreadsheet, the validation methodology used to confirm them, and the audit results.

### 13.1 Validation Methodology

The engine was validated by running both the spreadsheet and the TypeScript parametric engine with deterministic return sequences (fixed annual equity, bond, and inflation rates, no randomness). Year-by-year outputs were compared for portfolio balance, spending, SS benefit, RMD amounts, and depletion year.

The audit test suite (`tests/audit-deterministic.test.ts`) encodes this validation. An 8-year deterministic return sequence is hardcoded; expected values for key metrics were derived from the spreadsheet run with the same sequence.

### 13.2 Known Divergences

| Area | Divergence | Reason |
|---|---|---|
| Random number correlation | The spreadsheet draws a single RAND() per year and applies it to derive correlated equity/bond/inflation draws via inverse-normal lookup. The TypeScript engine draws independent normal samples per asset class per year. | The spreadsheet correlation is an artefact of Excel's single-RAND design, not a modelling intention. Independent draws are statistically preferable. The spreadsheet author confirmed this was not intentional. Impact on median outcomes is minimal; tail scenarios differ slightly. |
| Healthcare year-0 compounding | Both engines apply healthcare inflation starting in year 0. The premium entered by the user is treated as the prior-year base; year 0 adds one year of `healthcare_inflation_rate`. | Matches spreadsheet behaviour. See decisions log. |
| Taxable account gain assumption | Engine assumes 100% of taxable withdrawal is gain for capital gains tax purposes. Spreadsheet tracks cost basis more precisely using per-lot data. | Conservative simplification chosen to match v1.8 spreadsheet behaviour. Cost basis is stored per account for future refinement. |
| Inflation index initialisation | Engine uses `J[0] = 1 + inflation_rate[0]`; the spreadsheet effectively applies the same convention. An early implementation used `J[0] = 1.0`, which caused a one-year lag in all inflation-adjusted values and a NaN cascade during initial testing. This was corrected before release. | See section 12.1. |

### 13.3 Audit Results (April 2026)

The 8-year deterministic audit was run after all corrections. Results:

- Year-by-year portfolio balance: within ±$1 for all 8 years
- Total spending: within ±$1 each year
- SS benefit (both persons): within ±$0.01 each year
- RMD amounts: exact match at standard ages
- Depletion year: exact match across 10 test scenarios

The audit test file is the canonical regression guard. Any change to the simulation engine must pass the audit suite before being considered correct.

---

## 14. Input Validation Framework

The application uses a two-tier input validation system to catch data entry errors and warn users about unusual assumptions without blocking legitimate edge-case scenarios.

### 14.1 Validation Architecture

**Source:** `src/renderer/utils/validation.ts` defines `VALIDATION_RULES` — a record mapping field names to validation constraints.

**Validation Hook:** `src/renderer/hooks/useFieldValidation.ts` provides `validate(fieldName, value)` which:
1. Returns `{ valid: true }` if value is empty (all fields optional)
2. Checks hard limits (min/max) → returns `{ valid: false, error: "..." }` if violated
3. Checks soft limits (warnMin/warnMax) → returns `{ valid: true, warning: "..." }` if exceeded
4. Returns the first error encountered; warnings are independent

**Component Integration:** Input handlers call `validate()` on blur. If validation fails, the input:
- Is reset to its saved value
- Shows an error message (auto-focuses the field)
- Prevents save via early return

If validation succeeds, the value is saved.

### 14.2 Hard Limits (Errors)

Hard limits are logically impossible values. Violations are rejected and prevent save:

| Field | Min | Max | Rationale |
|---|---|---|---|
| `equity_alloc_pct` | 0 | 100 | Cannot be outside 0-100% |
| `pre_retirement_equity_alloc` | 0 | 100 | Cannot be outside 0-100% |
| `post_retirement_equity_alloc` | 0 | 100 | Cannot be outside 0-100% |
| `cola_effectiveness` | 0 | 100 | Cannot be outside 0-100% |
| `ss_cola_effectiveness` | 0 | 100 | Cannot be outside 0-100% |
| `survivor_pct` | 0 | 100 | Cannot be outside 0-100% |
| `effective_income_tax_rate` | 0 | 100 | Tax rate bounded 0-100% |
| `state_income_tax_rate` | 0 | 100 | Tax rate bounded 0-100% |
| `capital_gains_rate` | 0 | 100 | Tax rate bounded 0-100% |
| `spending_flexibility_pct` | 0 | 100 | Cannot exceed 100% flexibility |
| `withholding_pct` | 0 | 100 | Tax withholding 0-100% |
| `cash_reserve_rate` | -100 | 100 | Cannot exceed ±100% return |
| `equity_mean` | -100 | 100 | Cannot exceed ±100% return |
| `bond_mean` | -100 | 100 | Cannot exceed ±100% return |
| `annuity_expected_return` | -100 | 100 | Cannot exceed ±100% return |
| `annual_raise_pct` | 0 | 50 | No negative raises (salary decline via lower initial value or end income stream) |
| `rmd_start_age` | 59 | 150 | Earliest 401k withdrawal age; max reasonable age |
| `trial_count` | 1 | 100,000 | Practical bounds on simulation iterations |
| `bootstrap_block_length` | 1 | 1,000 | Historical data block size bounds |
| `random_seed` | 0 | 2,147,483,647 | 32-bit signed integer bound |
| `amount` (income) | 0 | ∞ | Cannot be negative |
| `balance` (accounts) | 0 | ∞ | Cannot be negative |
| `shares` | 0 | ∞ | Cannot be negative |
| `cost_basis_per_share` | 0 | ∞ | Cannot be negative |
| `assumed_price` | 0 | ∞ | Cannot be negative |
| `loss_carryforward` | 0 | ∞ | Cannot be negative |
| Year fields | 1900 | 2100 | Reasonable calendar bounds |

### 14.3 Soft Limits (Warnings)

Soft limits are realistic historical bounds. Violations are accepted but warned:

| Field | Warn Min | Warn Max | Rationale |
|---|---|---|---|
| `gross_salary` | — | $1M/year | $1M+ is unusual for a salary field |
| `annual_raise_pct` | — | 20% | Raises typically ≤20% annually |
| `glide_path_amount` | — | $1M/year | Rare to glide to $1M/year |
| `contrib_employer_match_cap` | — | $100k/year | Match caps rarely exceed $100k |
| `contrib_ira` | — | $100k/year | IRA contributions bounded by IRS limits |
| `contrib_roth_ira` | — | $100k/year | Roth contributions bounded by IRS limits |
| `contrib_taxable` | — | $1M/year | Unusual to invest $1M+/year into taxable |
| `cash_reserve_rate` | -5% | 10% | Historical cash rates rarely exceed ±5–10% |
| `equity_mean` | -50% | 50% | Equity returns typically −50% to +50% |
| `bond_mean` | -10% | 15% | Bond returns typically −10% to +15% |
| `annuity_expected_return` | -10% | 15% | Annuity rates typically −10% to +15% |
| `equity_stddev` | — | 25% | Equity volatility typically 15–25% |
| `bond_stddev` | — | 15% | Bond volatility typically 5–15% |
| `inflation_stddev` | — | 5% | Inflation volatility typically 1–5% |
| `amount` (income) | — | $1M/month | $1M/month income is extraordinary |
| `amount_targeted` (budget) | — | $10M/month | Budget items rarely exceed $10M/month |
| `amount_fallback` (budget) | — | $10M/month | Budget items rarely exceed $10M/month |
| `amount_lean` (budget) | — | $10M/month | Budget items rarely exceed $10M/month |
| `balance` (accounts) | — | $10M | Account balances rarely exceed $10M |
| `loss_carryforward` | — | $10M | Loss carryforwards rarely exceed $10M |
| `rmd_start_age` | 72 (dynamic) | — | Min age depends on birth year per SECURE 2.0 |

### 14.4 Dynamic RMD Validation

**Special case:** `rmd_start_age` validation is context-dependent, based on the person's birth date per IRS SECURE 2.0 rules:

- Born **before 1/1/1951**: min RMD age **72**
- Born **1/1/1951–12/31/1959**: min RMD age **73**
- Born **1/1/1960+**: min RMD age **75**
- **No birth date**: default to **72**

If user enters `rmd_start_age` below the calculated minimum, the value is rejected with an error. This is a hard limit — RMD start age is mandated by IRS rules. The validation is implemented in `PersonSection.tsx` via `calculateRmdAgeRequirement()` which examines the person's `birth_date` field.

### 14.5 UI/UX Integration

**Validation on blur:** All input handlers validate when the user leaves the field (onBlur event).

**Error display:** Validation errors appear below the input in red text. The invalid value is replaced with the previous saved value. The input auto-focuses so the user can immediately correct it.

**Warning display:** Validation warnings appear below the input in orange text. The value is accepted and saved. The user remains in control — they can override the warning if they have a reason to model an unusual scenario.

**All fields optional:** The app treats all fields as optional in terms of null/undefined acceptance. However, certain fields are required for the simulation to run (e.g., at least one person, at least one account, at least one budget item). Missing required data is flagged separately in the Results tab warning box, not by input validation.

---

## 15. Report Generation and Export

The application supports two export formats: PDF reports and CSV trial data.

### 15.1 PDF Report Export

**Entry point:** `src/main/ipc/export-handlers.ts` — `export:pdf` IPC handler

**Process:**

1. **User initiates export** — User clicks "Export PDF" on Results tab, selecting either:
   - `results-only` — summary statistics and charts only
   - `full-report` — all results plus input snapshots and run notes

2. **Create print window** — Hidden Electron BrowserWindow (1200×1600px, Letter size)
   - Preload script enabled for IPC communication
   - Context isolation enabled; no direct Node access
   - Window not shown to user (invisible during rendering)

3. **Load print-preview route** — PrintView component loads at `/#/print-preview`
   - Dev builds: loads from Vite dev server
   - Production builds: loads from packaged renderer bundle

4. **Send run data** — Main process sends via IPC:
   - `run` object with simulation results and trial_results array
   - `scenario` object with all input snapshots
   - `mode` flag (`results-only` or `full-report`)

5. **Render PDF content** — PrintReport component formats HTML:
   - Charts render using Recharts (styled for print)
   - Summary statistics in tabular format
   - Input snapshot shown if `full-report` mode
   - CSS media queries optimize for print (`@media print`)

6. **Convert to PDF** — Electron's `printToPDF()` with:
   - Page size: Letter (8.5″ × 11″)
   - Background printing enabled (prints colors/gradients)
   - No margins (CSS handles spacing)

7. **Write to disk** — Save dialog prompts user; file written to chosen path
   - Default filename: `monte-carlo-report-run-{runId}.pdf`
   - Format: PDF/1.4

8. **Cleanup** — Window closes; IPC handlers removed; memory freed

**Related files:**
- `src/main/ipc/export-handlers.ts` — PDF export orchestration
- `src/renderer/App.tsx` — PrintView component (receives print-request IPC)
- `src/renderer/components/results/PrintReport.tsx` — HTML formatting for print
- CSS print stylesheet (media print rules in component styles)

**Known behaviors:**
- Only one print job can run at a time; concurrent exports are blocked with error dialog
- Charts are rendered as SVG and scale losslessly in PDF
- Print window is invisible to user; no indication of progress (background operation)
- PDF generation takes 2–5 seconds depending on chart complexity

### 15.2 CSV Export

**Entry point:** `src/main/ipc/export-handlers.ts` — `export:csv` IPC handler

**Process:**

1. **User initiates export** — User clicks "Export CSV" on Results tab

2. **Query trial data** — Fetch all `trial_results` rows for the run

3. **Format as CSV** — Generate text with header row:
   ```
   trial_num,final_balance,depleted,depletion_year
   0,1250000,0,
   1,980000,0,
   2,0,1,2045
   ...
   ```

4. **Save dialog** — Prompt user for file location
   - Default filename: `simulation-run-{runId}.csv`
   - Filter: `.csv` files

5. **Write to disk** — UTF-8 text file

**Related files:**
- `src/main/ipc/export-handlers.ts` — CSV export logic

**Notes:**
- Simple columnar export; no nested data or complex structures
- `depletion_year` is empty string if trial did not deplete
- One row per trial; for 1,000 trial run = ~1,000 data rows
- File is human-readable and importable into Excel, R, Python, etc.

---

*End of Specification — v1.3*