# Monte Carlo Retirement Simulator — User Guide

> A Windows desktop application for retirement scenario planning using Monte Carlo simulation.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Getting Started](#2-getting-started)
3. [Application Layout](#3-application-layout)
4. [Input Validation](#4-input-validation)
5. [Managing Scenarios](#5-managing-scenarios)
6. [Inputs Tab](#6-inputs-tab)
7. [Budget Tab](#7-budget-tab)
8. [Stocks Tab](#8-stocks-tab)
9. [Results Tab](#9-results-tab)
10. [Quick Inputs Panel](#10-quick-inputs-panel)
11. [Running a Simulation](#11-running-a-simulation)
12. [Understanding Results](#12-understanding-results)
13. [Keyboard Shortcuts](#13-keyboard-shortcuts)
14. [Resetting the Application](#14-resetting-the-application)
15. [Key Concepts and Modeling Decisions](#15-key-concepts-and-modeling-decisions)
16. [Common Interpretation Mistakes](#16-common-interpretation-mistakes)
17. [Exporting Results](#17-exporting-results)

- [Appendix A: Importing a Scenario from JSON](#appendix-a-importing-a-scenario-from-json)

---

## 1. Overview

Monte Carlo answers a single question:

> Given your household's current assets, income streams, and spending plan, **what is the probability that your money lasts through your planning horizon?**

The app runs thousands of simulated retirement paths, each with a different random sequence of market returns and inflation. The percentage of paths in which your portfolio never runs out of money is your **success rate**.

All data is stored locally on your machine in a SQLite database. There is no cloud dependency and no account required.

---

## 2. Getting Started

On first launch, the app creates its database automatically at `%APPDATA%\monte_carlo\monte-carlo.db` and opens to an empty state with no scenarios.

From here you can:

- **Create your first scenario** — click **+ New Scenario** or use `Ctrl+N`.
- **Import an existing scenario** — click **Import from File** to load a JSON file (see [Appendix A](#appendix-a-importing-a-scenario-from-json)).

A scenario is a complete, self-contained model of a household: its people, accounts, income streams, budget, and simulation assumptions. You can have multiple scenarios and switch between them freely.

---

## 3. Application Layout

The window is split into two panels:

| Panel | Description |
|---|---|
| **Left sidebar** (fixed width) | Lists all your scenarios. Contains buttons to create, import, and reset. |
| **Right content area** | Four tabs: **Results**, **Inputs**, **Budget**, and **Stocks**. |

When no scenario is selected, the content area shows a prompt to create or select one. When a scenario is active, the app opens to the **Results** tab.

---

## 4. Input Validation

The app uses a two-tier validation system to catch data entry errors and warn you about unusual assumptions:

### Hard Limits (Errors)

**Hard limits** are absolute bounds on input values. Entering a value outside these limits produces an **error**:

- The invalid value is **rejected** — you cannot save it
- The input field is **reset** to its previous value
- An error message explains the constraint
- The field **auto-focuses** so you can immediately correct it

Examples:
- Equity allocation must be 0–100% (you cannot enter 50 as 5000%)
- Annual raise must be 0–50% (negative raises are not allowed)
- Equity returns must be −100% to +100% (you cannot enter 500% equity gain)

Hard limits exist for *logically impossible* values — values that would break the simulation engine or represent clear data entry mistakes.

### Soft Limits (Warnings)

**Soft limits** are realistic bounds based on historical norms. Entering a value outside soft limits produces a **warning**:

- The value is **accepted** — you can save it
- A warning message appears explaining why this value is unusual
- You remain in control — you can model abnormal scenarios if you have a reason

Examples:
- Salary > $1M/year triggers a warning (unusual but possible)
- Bond returns > 15% trigger a warning (historically rare)
- RMD start age below the age calculated from your birth date triggers an error (IRS rules are absolute)

Soft limits help you catch typos and unrealistic assumptions without forcing you to abandon valid edge-case scenarios.

---

## 5. Managing Scenarios

### Creating a scenario

Click **+ New Scenario** in the sidebar footer (or press `Ctrl+N`). Enter a name and press **Enter** or click **Create**. The new scenario opens on the Results tab.

### Switching scenarios

Click any scenario card in the sidebar to make it active. The content area updates immediately.

### Scenario cards

Each card shows:
- **Name** — the scenario label you assigned.
- **Success rate badge** — color-coded result from the most recent simulation run (green = ≥ 95%, amber = 85–94%, red = < 85%).
- **Last run date** — when the most recent simulation was executed.

### Right-click context menu

Right-click any scenario card to access:

| Action | Description |
|---|---|
| **Duplicate** | Deep-copies all inputs, accounts, income streams, and budget items into a new scenario. Run history is not copied. The copy is named with "(copy)" appended. |
| **Rename** | Opens an inline edit field. Confirm with **Enter**, cancel with **Escape**. |
| **Delete** | Permanently removes the scenario and all its data after a confirmation dialog. This cannot be undone. |

---

## 6. Inputs Tab

The Inputs tab is where you enter everything about your household. It is organized into four sections:

### 6.1 Household

- **Household Type** — toggle between **Single** and **Couple**. Switching to Single removes the second person and their accounts and income streams. Switching to Couple creates a second person slot.
- **Current Year** — the starting year for the simulation projection.

### 6.2 Person

For each person in the household, you can configure:

| Field | Description |
|---|---|
| Birth date | Used to derive age at each projected year and to determine the IRS SECURE 2.0 RMD start age automatically. |
| Retirement year | The year employment income ends. |
| Plan through year | The end of the simulation horizon for this person. Use the longer-lived person's horizon for couples. |
| Gross salary | Current annual gross income before retirement. Maximum $1M/year (warnings for unusual values). |
| Annual raise % | Expected yearly salary increase as a percentage (0–50%). Negative raises are not allowed — if salary is expected to decline, set a lower initial salary or end the income stream at an earlier retirement year. |
| Glide path year / amount | Optional: year and salary amount when income begins stepping down toward retirement. |
| 401k contribution % | Employee contribution rate as a percentage of gross salary. |
| Employer match % / cap | Employer match rate and the salary percentage cap it applies to. |
| IRA contribution | Annual traditional IRA contribution in dollars. |
| Roth IRA contribution | Annual Roth IRA contribution in dollars. |
| Taxable contribution | Annual taxable brokerage contribution in dollars. |
| Auto-escalation rate | Annual automatic increase to the 401k contribution percentage. |
| Contribution target account | Which of this person's 401k accounts to direct contributions into. Defaults to the first matching account. |
| RMD start age override | Optional. Leave blank (the common case) to let the app derive the correct age from birth date using IRS SECURE 2.0 rules. Only set this when you need to override the calculated value — for example, if you know your specific situation differs from the default determination. |

Fields save automatically when you leave them (on blur).

**RMD start age and SECURE 2.0:** The app determines each person's RMD start age individually from their birth date:

- Born **before January 1, 1951** → RMD starts at age **72**
- Born **January 1, 1951 – December 31, 1959** → RMD starts at age **73**
- Born **January 1, 1960 or later** → RMD starts at age **75**

The per-person calculation means that in a couple, each spouse can have a different RMD start age if their birth years straddle a boundary. If birth date is not provided, the app defaults to age 72 (the earliest RMD age).

**Validation:** If you attempt to enter an RMD start age below the calculated minimum for that person's birth year, the value will be rejected with an error. This is a hard limit — RMD ages are determined by IRS rules, not optional. The **RMD start age override** field exists for edge cases only; leave it blank for standard situations.

### 6.3 Accounts

Each person can have multiple investment accounts. Click **+ Add Account** under the person's section to add one.

| Field | Description |
|---|---|
| Account type | 401k, IRA, Roth 401k, Roth IRA, or Taxable brokerage. |
| Label | A descriptive name (e.g., "Fidelity 401k", "Vanguard IRA"). |
| Balance | Current account balance in dollars. |
| Equity allocation % | Per-account stock/bond split. Leave blank to inherit the scenario-level post-retirement default. |
| Cost basis | Taxable accounts only. Total cost basis used for capital gains calculation. |

**Equity allocation override:** Setting an equity allocation percentage on an individual account overrides the scenario-level post-retirement default for that account only. Accounts left blank inherit the scenario default. This lets you model real-world situations like a conservatively-allocated pension rollover IRA sitting alongside an aggressively-allocated brokerage account. Pre-retirement, all accounts use the scenario-level pre-retirement allocation regardless of per-account settings.

**Withdrawal order and sort position:** During simulation, the engine draws down accounts in this sequence: Taxable → Tax-deferred (401k + IRA combined) → Roth. Within each type group, accounts are depleted strictly in sort order — the first account in the group is fully exhausted before the next is touched. Sort order is a first-class control: drag the handle on each account card to set the position. An IRA you want to preserve as long as possible belongs later in the sort order; one you want drawn first belongs earlier.

**Account type tax treatment:**

| Type | Withdrawals | Subject to RMDs? |
|---|---|---|
| 401k | Fully taxable as ordinary income | Yes |
| IRA | Fully taxable as ordinary income | Yes |
| Roth 401k | Tax-free | No (post-2024 rules) |
| Roth IRA | Tax-free | No |
| Taxable | Capital gains tax on gain above cost basis | No |

### 6.4 Income Streams

Each person can have multiple guaranteed income streams. Click **+ Add Stream** to add one.

| Field | Description |
|---|---|
| Type | Social Security, Pension, Annuity, or Other. |
| Label | Descriptive name (e.g., "Don SS", "Vicki Annuity"). |
| Amount | Annual amount in today's dollars. |
| Start year | Year payments begin. |
| End year | Year payments end. Leave blank for a lifetime stream. |
| Has COLA | Whether this stream adjusts for inflation. |
| COLA effectiveness | Fraction of CPI that the COLA captures (default 0.75 for Social Security, meaning the benefit grows at 75% of measured CPI). |
| Survivor % | Annuity streams only: percent of the benefit that continues after the annuity owner dies and the other spouse is still alive. Enter `100` for full continuation or `50` for half continuation. |

**Annuity-specific fields** (shown only when Type = Annuity):

| Field | Description |
|---|---|
| Annuity type | Qualified (pre-tax), Non-Qualified (after-tax with exclusion ratio), or Roth (tax-free). |
| Cost basis | Non-Qualified only: total premiums paid into the annuity. Used to compute the exclusion ratio. |
| Expected return | Non-Qualified only: IRS-calculated expected total return. If left blank, the app calculates it from the payment amount and IRS life expectancy tables. |
| Basis recovered | Read-only. Running total of tax-free principal already returned. Once fully recovered, 100% of payments become taxable. |

**Survivor % behavior:** The value only affects years after the first death in a couple. If both spouses have similar longevity assumptions, the impact window can be short. Setting Survivor % to `100` keeps annuity cashflow unchanged after first death; setting `50` reduces it to half during survivor-only years.

**Non-qualified annuity exclusion ratio lifecycle:** Each payment is split into a tax-free fraction (cost basis ÷ expected return) and a taxable fraction. The tax-free portion reduces the "basis recovered" balance. Once the accumulated tax-free payments equal the original cost basis, the exclusion ratio expires and 100% of all subsequent payments become taxable as ordinary income. The Basis Recovered field lets you track this across simulation years. The simulation engine pre-calculates the taxable portion of each annuity payment before passing it to the tax engine — the tax engine itself does not contain exclusion ratio logic.

### 6.5 Income Preview

Below the income stream cards is a read-only projected guaranteed income table. It shows year-by-year total guaranteed income derived from your configured income streams, updated live as you make changes. Use this to sanity-check your Social Security start year, COLA path, and annuity exclusion ratio.

### 6.6 Simulation Assumptions

Below the Income Preview is the Simulation Assumptions section. These are the full set of simulation parameters:

**Market returns (parametric engine):**
- Equity mean return and standard deviation
- Bond mean return and standard deviation

**Inflation:**
- Inflation mean and standard deviation
- Healthcare inflation rate
- Healthcare premium above CPI (for historical bootstrap engine)
- Social Security COLA effectiveness

**Tax and spending:**
- Effective income tax rate (flat-rate model)
- Standard deduction (inflation-indexed during simulation)
- Capital gains tax rate
- State income tax rate
- SS taxable fraction (typically 0.85)
- Spending flexibility percentage (how much spending can be cut in a bad year)
- Spending start year (optional: override when household spending/draws begin — see below)
- Spending phase-down year and percentage (optional: model reduced spending in later retirement)
- Cash reserve enabled / rate / starting amount

**Portfolio:**
- Pre-retirement equity allocation
- Post-retirement equity allocation (scenario default, overridable per account)
- Withdrawal order

**Simulation control:**
- Number of trials (default 1,000)
- Bootstrap block length (historical engine; default 5 years)
- Random seed (optional; fixes the random sequence for reproducibility)
- Inflation source for historical engine (bootstrapped CPI or parametric draw)

Many of these fields are also accessible from the **Quick Inputs panel** on the Results tab without leaving the results view (see [Section 10](#10-quick-inputs-panel)).

---

## 6. Budget Tab

The Budget tab defines your household's retirement spending plan.

### Spending tiers

You define spending at three levels of austerity. The **active tier** is the one used by the simulation as the base spending amount.

| Tier | Intended use |
|---|---|
| **Targeted** | Normal retirement lifestyle — what you actually plan to spend. |
| **Fallback** | Moderate belt-tightening if the portfolio underperforms. |
| **Lean** | Minimum acceptable spending in a sustained downturn. |

Click the **Targeted / Fallback / Lean** buttons at the top of the tab to switch the active tier.

The simulation's spending flexibility feature works *within* the active tier — it can reduce spending by up to the configured flexibility percentage when the portfolio underperforms. The tier selector picks which base level is used.

### Budget categories

Line items are grouped into four categories:

| Category | Examples |
|---|---|
| **Essentials** | Housing, food, utilities, transportation |
| **Healthcare** | Premiums, out-of-pocket, long-term care |
| **Discretionary** | Travel, hobbies, dining, entertainment |
| **Giving** | Charitable donations, gifts to family |

### Entering amounts

All amounts are **monthly**. The simulation multiplies by 12 to get the annual spending figure. Category subtotals and the grand total footer are also shown monthly, with the annual equivalent displayed in grey.

### Adding and removing items

- Click **+ Add Item** inside any category to add a new line.
- Click the remove icon on a line to delete it.
- Drag the handle to reorder lines within a category.

---

## 8. Stocks Tab

The Stocks tab tracks RSU/stock positions. It does not affect the Monte Carlo simulation directly — it is a planning worksheet for stock compensation.

### Vested lots

Each row represents shares already vested that you plan to sell.

| Column | Description |
|---|---|
| Acquisition date | When the shares were acquired (used for long-term vs. short-term determination). |
| Shares | Number of shares. |
| Cost basis / share | Per-share cost basis. |
| Assumed price | Expected sale price. |
| Sale year | Year you plan to liquidate. |
| Loss carryforward | Capital loss to apply against this sale. |
| Gross proceeds | Computed: shares × assumed price. |
| Gain | Computed: gross proceeds − total cost basis − loss carryforward. |
| Tax | Computed: gain × capital gains rate. |
| Net | Computed: gross proceeds − tax. |

### Unvested schedule

Each row represents a future vest.

| Column | Description |
|---|---|
| Vest date | When the shares vest. |
| Shares | Number of shares to vest. |
| Assumed price | Expected price at vest. |
| Withholding % | Tax withholding rate applied at vest. |
| Sell on vest | Whether to immediately liquidate at vest. |

---

## 9. Results Tab

The Results tab is the primary workspace once inputs are configured. It contains the simulation controls, a Quick Inputs panel for last-minute adjustments, and all result displays.

### Run controls

At the top of the tab:

- **Engine** — choose Parametric or Historical Bootstrap (see [Section 10](#10-running-a-simulation)).
- **Run Note** — an optional label attached to this run (e.g., "Higher equity", "Baseline"). Useful for tracking what changed between runs in the history table.
- **Trials** — shows the trial count from Simulation Assumptions (read-only here; change it in the Inputs tab or Quick Inputs panel).
- **Run Simulation** button — starts the simulation. A progress bar shows completion percentage while running.

Warnings appear above the run button if the active budget tier is empty, no persons are configured, or no accounts are configured.

### Summary card

After running, a summary card shows the selected run's key statistics:

| Metric | Description |
|---|---|
| **Success Rate** | Percentage of trials in which the portfolio never depleted. Color-coded: green (≥ 95%), amber (85–94%), red (< 85%). |
| Median Balance | Ending portfolio balance at the 50th percentile. |
| Mean Balance | Average ending balance across all trials. |
| 10th / 25th / 75th / 90th Percentile | Distribution of ending balances. |
| Min / Max | Extremes of the outcome distribution. |
| Failures | Count of trials where the portfolio depleted, out of total trials run. |
| Median Depletion Year | If failures occurred, the median year in which depletion happened. |

### Outcome distribution chart

A histogram of ending balances across all trials. When both the parametric and historical engines have been run, both distributions are overlaid in the same chart for comparison.

### Failure timing chart

A bar chart showing in which age ranges portfolio depletion occurred, grouped in 3-year bands. Only shown if the selected run has at least one failure.

### Engine comparison table

When both engines have been run, a side-by-side table compares success rate, median balance, mean balance, 10th and 90th percentile, and failure count.

### Run history table

All simulation runs for the active scenario are listed chronologically. Click any row to update the summary card and failure timing chart to reflect that run's results. Each row shows:

- Run number
- Date and time
- Engine used
- Trial count
- Success rate (color-coded)
- Median balance
- Optional note

Click the trash icon on any row to permanently delete that run and its trial results.

### Why run history matters — input snapshots

Every simulation run permanently records a complete snapshot of all inputs at the moment the run was executed. This includes the full account list, all income stream amounts, budget totals, and every simulation parameter — including any annotation notes attached to Quick Inputs fields.

This means the run history is not just a log of outcomes. It is an auditable record of what you modeled and why. If you change an assumption and re-run, the original run remains intact with its original inputs. You can click any row in the history table to inspect its results without worrying that your current inputs have altered it. This is the correct behavior when inputs change over time — for example, after updating your expected equity return following a forecast revision.

---

## 10. Quick Inputs Panel

The Quick Inputs panel sits between the run controls and the results on the Results tab. It lets you adjust the most commonly tweaked simulation parameters without navigating to the Inputs tab.

**Changes persist immediately** to the scenario's saved state — there is no save button and no confirmation step. The change is written to the database as soon as you leave the field. Changing a value here does not automatically trigger a new simulation run; you must click Run Simulation explicitly. This lets you adjust several assumptions before committing to a run.

**Snapshot capture:** When you run a simulation, the full set of Quick Inputs values — including any annotation notes — is captured in that run's input snapshot. The snapshot is permanent; it does not change if you later modify the Quick Inputs. This means a run's note-annotated assumptions (e.g., "Vanguard 10-yr forward, Mar 2026" on the equity mean field) remain readable in run history even after you update the value for a subsequent run.

### Sections

| Section | Fields |
|---|---|
| **Market Returns** | Equity mean, equity std dev, bond mean, bond std dev |
| **Inflation** | Inflation mean, inflation std dev, healthcare inflation rate, SS COLA effectiveness |
| **Tax & Spending** | Effective income tax rate, spending flexibility %, healthcare premium above CPI, cash reserve on/off, cash reserve rate, starting cash reserve |
| **Budget Scenario** | Active budget tier selector |

### Annotation notes

Each field has a small info icon to its right. This is the **tweakable field annotation** feature:

- **No note:** the icon appears at low opacity and does not draw attention.
- **Note set:** the icon is fully visible. Hover over it to read the justification note in a tooltip.
- **Editing a note:** click the icon to open a small popover with a text area. The note saves when you click away or press Enter.

Notes are captured in the run history snapshot, so you can later see exactly what assumption was in place — and why — for any historical run.

---

## 11. Running a Simulation

### Choosing an engine

**Parametric engine**
Draws annual equity returns, bond returns, and inflation from normal distributions using the means and standard deviations you configure. Fast, flexible, and easy to understand. Best for sensitivity testing — change one assumption and re-run.

**Historical Bootstrap engine**
Samples real multi-year blocks from the Damodaran dataset (U.S. market returns 1928–2024). Each block is 5 years long by default, preserving short-run autocorrelation — a bear market year is more likely to be followed by another weak year than by a strong recovery, because the block carries that sequence intact. Blocks are stitched together to cover the full planning horizon. This engine tests your plan against the actual variability of historical markets, including the Great Depression, stagflation of the 1970s, and dot-com bust.

The key implication: the bootstrap engine is better than the parametric engine at capturing **sequence-of-returns risk** — the danger that a severe downturn in the early years of retirement causes permanent damage to a portfolio before it can recover. Because bad years cluster in blocks, a bootstrapped trial can produce multi-year drawdown sequences that a memoryless parametric draw is unlikely to generate.

Both engines produce identical output shapes and can be compared side by side on the Results tab.

**Shared return draw within a year:** Both engines apply a single equity return and a single bond return to all accounts in the same year. Accounts differ only in their equity/bond allocation split. There is no account-level return diversification — a 60/40 account and a 70/30 account both experience the same underlying market year, just weighted differently. This accurately reflects how correlated equity and bond markets actually are.

### Workflow

1. Confirm your inputs are complete (the warning box will flag missing data).
2. Select an engine.
3. Optionally add a run note.
4. Click **Run Simulation**.
5. Watch the progress bar — 1,000 trials typically completes in a few seconds.
6. Review the summary card and charts.
7. If you want to test a different assumption, adjust it in Quick Inputs or the Inputs tab, then run again.

Every run is saved permanently in run history with a full snapshot of the inputs used at that moment. You can always go back and see exactly what the scenario looked like for any historical run.

---

## 12. Understanding Results

### Success rate benchmarks

| Color | Rate | Interpretation |
|---|---|---|
| Green | ≥ 95% | Strong plan. The portfolio survives in 19 out of 20 simulated paths. |
| Amber | 85–94% | Acceptable but worth scrutiny. Consider reducing spending or increasing savings. |
| Red | < 85% | High risk of depletion. Material changes are likely needed. |

The success rate is a useful headline, but it is not the whole picture. Two plans can both show 90% success while having very different risk profiles: one may fail mostly in the final years after a long drawdown, while the other may fail early and catastrophically. Always read the Failure Timing chart alongside the success rate to understand when failures occur — the timing determines how much room you have to adapt.

### Reading the distribution

The outcome distribution chart shows the full spread of ending balances. A wide spread means your outcomes are highly sensitive to market returns; a narrow cluster means your guaranteed income provides good insulation.

A left-skewed distribution with a spike near zero indicates a scenario where most trials succeed but a meaningful minority experience catastrophic depletion.

### Comparing engines

The parametric engine assumes returns are drawn independently each year from a fixed distribution — it is memoryless. The historical bootstrap preserves real sequences, including multi-year bull and bear markets. If the historical engine shows a materially lower success rate, your plan may be more exposed to sequence-of-returns risk than the parametric results suggest.

### Spending start year (staggered retirement)

By default, the simulation begins household spending in the year the **earliest-retiring person** stops working. For a couple where both retire in the same year this is irrelevant, but if one person retires before the other it means full retirement spending begins while the working spouse is still earning — which may or may not match your intentions.

Set **Spending Start Year** in the Simulation Assumptions panel to override this. Common use cases:

- **One spouse retires early, the other continues working** — set Spending Start Year to the working spouse's retirement year. Spending draws won't begin until then. Both spouses' contributions still stop individually at their own retirement years.
- **Phased retirement** — set Spending Start Year to the year you expect to actually begin drawing from the portfolio, if that differs from either person's formal retirement date.

Leave the field blank to use the default (earliest retirement year). The field has no effect in single-person scenarios.

### Spending flexibility

If you have configured a spending flexibility percentage, the simulation checks the prior year's **real return** (nominal return minus inflation) at the start of each year. If that real return was negative, base spending is reduced by the flexibility percentage for the current year. If the prior year's real return was non-negative, full spending is restored.

The trigger is the prior year's real return, not the portfolio balance level. A year with modest nominal gains but high inflation will trigger the cut. A year with a market recovery will restore full spending immediately, regardless of how much recovery has occurred. The cut is non-compounding — a second consecutive bad year does not reduce spending further below the already-cut level.

### RMDs

Required Minimum Distributions are automatically calculated for 401k and IRA accounts based on each person's birth date and the IRS SECURE 2.0 rules. In a couple, each person has their own RMD start age derived separately from their birth year. If your planned withdrawal in a given year is less than the required RMD, the full RMD is still withdrawn and passed through the tax engine. This can meaningfully increase taxable income in later years even when the portfolio would not otherwise require a withdrawal.

### Interpreting failure

Not all failures are equal. The two questions to ask are *how often* and *when*.

**How often:** The success rate gives the count. A 5% failure rate (50 failures in 1,000 trials) may be acceptable if those failures cluster in improbable extreme scenarios; it may be alarming if they represent realistic near-median paths.

**When:** The Failure Timing chart shows when depletion occurred, broken into 3-year age bands. Early failures (before age 80) are more serious than late failures (after age 90) because they leave less time to adapt and suggest the plan is structurally underfunded. The Median Depletion Year in the summary card is the anchor: if the median failure year is in your late 80s, the plan has substantial runway before risk materializes. If the median failure year is in your early 70s, the plan needs structural changes, not marginal adjustments.

Late-stage failures (ages 85+) that constitute a small percentage of trials often reflect tail-risk scenarios — extraordinary sequences of bad years — rather than a flawed baseline plan. Early-stage failures suggest the baseline assumptions themselves are too optimistic.

### When the two engines disagree

If the parametric and historical engines produce materially different success rates (more than ~5 percentage points), the likely explanation is **sequence-of-returns risk**:

- The parametric engine draws each year independently, which tends to smooth returns over the horizon. Extreme multi-year sequences are underrepresented.
- The historical bootstrap preserves real sequences, including the Great Depression, the 1973–1974 bear market, and the 2000–2002 dot-com bust. If any of those sequences begin during your early retirement years in a trial, the portfolio may not recover.

**What to trust:** When the historical engine shows a lower success rate, treat it as the more conservative and more realistic estimate of sequence risk. The parametric rate is still useful for sensitivity testing (changing one assumption at a time), but may be overconfident about sustained multi-year downturns.

**What to change:** If the gap is large, consider: increasing guaranteed income (annuity, pension, delaying Social Security), reducing spending in the Fallback or Lean tiers, shifting the active budget tier, or building a larger cash reserve that buffers early-retirement market exposure. An equity allocation glide path that starts higher pre-retirement and steps down at retirement is also worth modeling.

---

## 13. Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+N` | Open the New Scenario dialog |
| `Ctrl+R` | Switch to the Results tab |

---

## 14. Resetting the Application

**Reset Application** wipes all scenarios and data from the database. Use this to start completely fresh.

**This operation is destructive.** Before wiping, the app automatically archives your current database to a timestamped backup file (`monte-carlo-backup-YYYY-MM-DD-HH-MM-SS.db`) in the same directory as the live database. The success message shows the full path to the backup file.

To proceed:

1. Click **Reset Application** in the sidebar footer.
2. Read the warning dialog.
3. Type `RESET` in the confirmation field.
4. Click **Reset**.

The app will show the empty state after reset. Your backup file is retained and can be manually restored by replacing the live database file (`%APPDATA%\monte_carlo\monte-carlo.db`).

---

## 15. Key Concepts and Modeling Decisions

### What the simulation models

- Pre-retirement savings accumulation (salary, raises, 401k employee and employer contributions, IRA, Roth IRA, taxable contributions)
- Portfolio returns with per-account or scenario-level equity/bond allocation
- Inflation-adjusted spending with phase-down and flexibility
- Guaranteed income streams (Social Security, pension, annuity) with COLA and survivor benefits
- Annuity exclusion ratio for non-qualified annuities
- Withdrawal sequencing (taxable → tax-deferred → Roth) with RMD floor
- Flat-rate income tax on ordinary income above the standard deduction
- Capital gains tax on taxable account withdrawals
- Cash reserve accumulation and drawdown

### What the simulation does not model

- Annuity pricing or selection (enter the annuity payout amount as an income stream)
- Current cashflow tracking or income dashboards
- Housing equity
- Estate or legacy planning
- Bracket-based tax modeling (the interface is built and ready; the implementation ships in a future version)
- Side-by-side scenario comparison views (use the run history table within a single scenario, or duplicate a scenario and compare the sidebar badges)

### Correlated returns across accounts

All accounts experience the same underlying equity return and bond return in each simulated year. Accounts differ only in their equity/bond allocation split, not in the market they are exposed to. This means holding multiple accounts does not provide diversification against market risk — a year with a −20% equity return affects every account simultaneously. The benefit of multiple accounts is in tax efficiency, withdrawal sequencing, and individual allocation overrides, not in return diversification.

### Healthcare inflation compounds from day one

Healthcare spending uses its own inflation rate (default 6.5%), compounded from the first year of the simulation. It does not track general CPI. This means healthcare is the fastest-growing expense in the model by design, regardless of how general inflation behaves. If your scenario has a large healthcare budget category, this rate has an outsized effect on long-horizon outcomes — a 6.5% annual increase doubles healthcare costs in roughly 11 years.

### Social Security COLA effectiveness

The SS COLA effectiveness parameter (default 0.75) reflects the empirical finding that the CPI-W measure used to set SS COLAs has historically understated retiree cost increases. A value of 0.75 means your projected SS benefit grows at 75% of the simulated CPI rate each year. Setting it to 1.0 gives full CPI pass-through.

The COLA formula is applied as an exponent on the cumulative inflation ratio, not as a simple multiplier on the annual rate — this correctly models compounding behavior over long horizons.

### Data storage

All data lives in a single SQLite file on your local machine. The default location is `%APPDATA%\monte_carlo\monte-carlo.db`. No data is ever sent to a server.

---

## 16. Common Interpretation Mistakes

### Fixating on the success rate headline

The success rate is a summary statistic, not a complete risk assessment. A 94% success rate does not mean "you will be fine 94% of the time in the future" — it means that 94% of simulated paths under your chosen assumptions did not deplete. The quality of that number depends entirely on whether your assumptions are realistic. Check the Failure Timing chart to understand when and how failures occur, and run both engines to see whether the number is stable across methods.

### Ignoring tail risk

The outcome distribution chart matters as much as the success rate. A plan with a 95% success rate but a long left tail — many trials ending near zero — is more fragile than a plan with a 93% success rate and a compressed, tight distribution. The p10 balance (10th percentile ending balance) is often a more useful risk metric than the success rate alone: it tells you what the bottom 10% of outcomes looks like in dollar terms.

### Treating the parametric success rate as definitive

The parametric engine is excellent for sensitivity analysis but tends to underestimate sequence-of-returns risk. Before concluding a plan is sound, run the historical bootstrap engine and compare. A gap of more than a few points is a signal that your plan has meaningful exposure to multi-year drawdown sequences.

### Underestimating healthcare inflation

The default healthcare inflation rate of 6.5% is not conservative — it is historically grounded. Reducing it to match general inflation meaningfully understates the long-run healthcare cost burden. Unless you have specific evidence that your healthcare expenses will not grow faster than general prices, leave the healthcare inflation rate at or above 6%.

### Misreading spending tiers

The three spending tiers (Targeted, Fallback, Lean) are inputs you define, not automatic protection. The simulation uses whichever tier you select as active — it does not automatically switch to Fallback if the portfolio underperforms. The spending flexibility parameter handles in-year reductions within the active tier. If you want to model a scenario where the household commits to Fallback spending from the start, select Fallback as the active tier before running.

---

## 17. Exporting Results

### PDF Report Export

The **Export PDF** button on the Results tab generates a formatted PDF report of your simulation run.

**Export modes:**

| Mode | Contents |
|---|---|
| **Results Only** | Summary statistics, outcome distribution chart, failure timing chart, engine comparison table (if both engines run). Most compact; suitable for quick reference. |
| **Full Report** | All results plus complete input snapshot (assumptions, all fields, scenario details, annotated notes). Suitable for documentation and audit trails. |

**Process:**

1. Click **Export PDF** button on the Results tab
2. Select export mode (Results Only or Full Report)
3. Choose a save location and filename
4. The app generates the report (background operation, takes 2–5 seconds)
5. PDF opens in your default PDF viewer

**Note:** Only one PDF export can run at a time. If you attempt to export while another is in progress, an error dialog appears.

### CSV Trial Data Export

The **Export CSV** button exports the raw trial outcomes as a spreadsheet-compatible text file.

**Contents:**

Each row represents one trial:
```
trial_num,final_balance,depleted,depletion_year
0,1250000,0,
1,980000,0,
2,0,1,2045
```

**Use cases:**

- Import into Excel, Python, or R for custom analysis
- Create your own charts or statistical summaries
- Audit the distribution of outcomes beyond the app's built-in visualizations

---

## Appendix A: Importing a Scenario from JSON

The **Import from File** button in the sidebar accepts a JSON file that pre-populates a complete scenario. There is no export feature in the app — this path is intended for power users who want to programmatically populate a scenario (for example, from a spreadsheet or a script).

### How to import

1. Click **Import from File** in the sidebar.
2. Select a `.json` file.
3. A preview dialog shows the scenario name, household type, person count, total account balance, income stream count, monthly budget total, and stock lot count.
4. Click **Import** to create the scenario and navigate to its Inputs tab, or **Cancel** to abort.

### Required top-level structure

```json
{
  "budget_amounts_unit": "monthly",
  "scenario": { ... },
  "persons": [ ... ],
  "accounts": [ ... ],
  "income_streams": [ ... ],
  "budget_items": [ ... ],
  "stock_lots": [ ... ]
}
```

`budget_amounts_unit` must be present and set to `"monthly"`. All budget amounts in `budget_items` must be monthly values; the app stores them as-is without multiplication.

---

### `scenario` object

| Field | Type | Notes |
|---|---|---|
| `name` | string | Scenario label displayed in the sidebar |
| `household_type` | string | `"Single"` or `"Couple"` |
| `current_year` | integer | Starting year for the simulation projection |
| `active_budget_tier` | string | `"targeted"`, `"fallback"`, or `"lean"` |
| `tax_engine_id` | string | `"flat_rate"` (only supported value) |
| `notes` | string \| null | Optional free-text notes |
| `sim_params` | object | Simulation parameters — see below |

**`sim_params` fields** (all numeric unless noted):

| Field | Example | Description |
|---|---|---|
| `equity_mean` | `0.07` | Mean annual equity return |
| `equity_stddev` | `0.15` | Std dev of equity return |
| `bond_mean` | `0.035` | Mean annual bond return |
| `bond_stddev` | `0.06` | Std dev of bond return |
| `inflation_mean` | `0.035` | Mean annual inflation |
| `inflation_stddev` | `0.015` | Std dev of inflation |
| `healthcare_inflation_rate` | `0.065` | Healthcare-specific inflation rate |
| `healthcare_premium` | `18000` | Annual healthcare premium in today's dollars |
| `ss_cola_effectiveness` | `0.85` | Fraction of CPI applied to SS COLA |
| `effective_income_tax_rate` | `0.16` | Flat effective federal income tax rate |
| `state_income_tax_rate` | `0.0` | Flat state income tax rate |
| `standard_deduction` | `35500` | Annual standard deduction |
| `capital_gains_rate` | `0.15` | Flat capital gains tax rate |
| `ss_taxable_fraction` | `0.85` | Fraction of SS income that is taxable |
| `spending_flexibility_pct` | `0.15` | Max spending reduction in a bad year |
| `spending_start_year` | `null` | Year household spending/draws begin; null = earliest retirement year |
| `spending_phasedown_year` | `2040` | Year spending begins to step down (or null) |
| `spending_phasedown_pct` | `0.15` | Fraction to reduce spending at phase-down year |
| `healthcare_premium_vs_cpi` | `0.025` | Historical engine: healthcare premium excess over CPI |
| `cash_reserve_enabled` | `true` | Whether the cash reserve is active |
| `cash_reserve_rate` | `0.02` | Cash reserve interest rate |
| `starting_cash_reserve` | `0` | Starting cash reserve balance |
| `pre_retirement_equity_alloc` | `0.80` | Equity allocation before retirement |
| `post_retirement_equity_alloc` | `0.60` | Default equity allocation after retirement |
| `withdrawal_order` | `"taxable_traditional_roth"` | Only supported value |
| `trial_count` | `1000` | Number of simulation trials |
| `bootstrap_block_length` | `5` | Historical engine block size in years |
| `random_seed` | `null` | Integer seed for reproducibility, or null |
| `inflation_source_historical` | `"historical"` | `"historical"` or `"parametric"` |

Each `sim_params` field can be either a plain value or an annotated object `{ "value": 0.07, "note": "Vanguard 10-yr forecast" }`. Both forms are accepted.

---

### `persons` array

One object per person. Couples have two entries with `slot` 1 and 2.

| Field | Type | Notes |
|---|---|---|
| `slot` | integer | `1` or `2` |
| `birth_date` | string | ISO 8601 date: `"YYYY-MM-DD"` |
| `retirement_year` | integer | Year employment income ends |
| `plan_through_year` | integer | End of simulation horizon |
| `gross_salary` | number | Current annual gross salary |
| `annual_raise_pct` | number | e.g. `0.03` for 3% |
| `glide_path_year` | integer \| null | Year income begins stepping down |
| `glide_path_amount` | number \| null | Salary at glide path year |
| `contrib_401k_pct` | number | Employee 401k deferral rate |
| `contrib_employer_match_pct` | number | Employer match rate |
| `contrib_employer_match_cap` | number | Salary % cap on employer match |
| `contrib_ira` | number | Annual traditional IRA contribution |
| `contrib_roth_ira` | number | Annual Roth IRA contribution |
| `contrib_taxable` | number | Annual taxable brokerage contribution |
| `auto_escalation_rate` | number | Annual auto-increase to 401k deferral |

---

### `accounts` array

| Field | Type | Notes |
|---|---|---|
| `person_slot` | integer | Must match a `slot` value in `persons` |
| `account_type` | string | `"401k"`, `"ira"`, `"roth_401k"`, `"roth_ira"`, or `"taxable"` |
| `label` | string | Display name, e.g. `"Fidelity 401k"` |
| `balance` | number | Current balance in dollars |
| `equity_alloc_pct` | number \| null | Per-account override; null inherits scenario default |
| `cost_basis` | number \| null | Taxable accounts only |
| `sort_order` | integer | Withdrawal order within account type group |

---

### `income_streams` array

| Field | Type | Notes |
|---|---|---|
| `person_slot` | integer | Must match a `slot` value in `persons` |
| `type` | string | `"ss"`, `"pension"`, `"annuity"`, or `"other"` |
| `label` | string | Display name |
| `amount` | number | Annual amount in today's dollars |
| `start_year` | integer | Year payments begin |
| `end_year` | integer \| null | Year payments end; null = lifetime |
| `has_cola` | integer | `1` or `0` |
| `cola_effectiveness` | number | e.g. `0.85` |
| `survivor_pct` | number \| null | Annuity only: fraction continuing to surviving spouse in JSON/import format (`1.0` = 100%, `0.5` = 50%). In the app UI this is entered as a percent (`100`, `50`). |
| `annuity_type` | string \| null | `"qualified"`, `"non_qualified"`, or `"roth"` |
| `annuity_cost_basis` | number \| null | Non-qualified only |
| `annuity_expected_return` | number \| null | Non-qualified only; null = auto-calculated |
| `annuity_basis_recovered` | number | Running recovered basis; typically `0` on import |
| `sort_order` | integer | Display order |

---

### `budget_items` array

All amounts are **monthly**.

| Field | Type | Notes |
|---|---|---|
| `category` | string | `"essentials"`, `"healthcare"`, `"discretionary"`, or `"giving"` |
| `label` | string | Line item name |
| `amount_targeted` | number | Monthly amount for the Targeted tier |
| `amount_fallback` | number | Monthly amount for the Fallback tier |
| `amount_lean` | number | Monthly amount for the Lean tier |
| `notes` | string \| null | Optional notes |
| `sort_order` | integer | Display order within category |

---

### `stock_lots` array

Use `lot_type: "vested"` for shares already vested and `lot_type: "unvested"` for future vests. Fields not applicable to a lot type should be `null`.

| Field | Type | Notes |
|---|---|---|
| `lot_type` | string | `"vested"` or `"unvested"` |
| `acquisition_date` | string \| null | Vested lots: ISO 8601 date |
| `vest_date` | string \| null | Unvested lots: ISO 8601 date |
| `shares` | number | Number of shares |
| `cost_basis_per_share` | number \| null | Vested lots only |
| `assumed_price` | number | Expected price per share |
| `sale_year` | integer \| null | Vested lots: planned liquidation year |
| `withholding_pct` | number \| null | Unvested lots: tax withholding rate |
| `sell_on_vest` | integer | Unvested lots: `1` to auto-sell, `0` to hold |
| `loss_carryforward` | number \| null | Capital loss to offset this lot's gain |
| `sort_order` | integer | Display order |
