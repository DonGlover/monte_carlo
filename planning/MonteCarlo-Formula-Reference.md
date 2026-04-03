# MonteCarlo.xlsx — Annotated Formula Reference

Every formula in the spreadsheet, organized by sheet and column, with plain-English explanations.
Formulas are shown as canonical patterns (row numbers normalized to `{R}` where repeated).
Variants are shown where a column uses a different formula in its first row vs subsequent rows.

---

## How to read this document

- **First row formula** — the formula used in the first data row (usually row 2), which often initializes from named ranges rather than prior rows
- **Subsequent row formula** — the formula used for all rows after the first, which typically references the prior row
- **Named ranges** — the spreadsheet uses named ranges extensively (e.g. `equity_mean`, `p1_birth_date`). These map to cells on the Inputs sheet unless otherwise noted
- **⚠ Warning** — flags a formula that is a known source of implementation bugs

---

## Sheet: Single Run (Parametric Engine)

The core simulation engine. Each row is one calendar year from `current_year` through `plan_end_year`. Columns left to right represent: time/age, random returns, income, contributions, portfolio mechanics, spending, withdrawals, taxes, and account balances.

---

### A — Year

```
Row 2:      =current_year
Row 3+:     =A{R-1} + 1
```

**Purpose:** Calendar year for this row. Starts at `current_year` (from Inputs) and increments by 1 each row. All other time-dependent calculations reference this column.

---

### B — P1 Age

```
=A{R} - YEAR(p1_birth_date) - IF(OR(MONTH(p1_birth_date)>1, DAY(p1_birth_date)>1), 1, 0)
```

**Purpose:** Person 1's age in the given year. Subtracts birth year from calendar year, then subtracts 1 if the birthday has not yet occurred in that calendar year (i.e. birth month/day is past January 1). This gives floor age rather than age at year end.

**Why the IF clause:** Without it, someone born September 1 would be shown as age 67 for all of 2026 even though they don't turn 67 until September. The correction ensures age reflects "age as of January 1 of that year."

---

### C — P2 Age

```
=IF(household_type="Single", "", A{R} - YEAR(p2_birth_date) - IF(OR(MONTH(p2_birth_date)>1, DAY(p2_birth_date)>1), 1, 0))
```

**Purpose:** Person 2's age, same logic as P1. Returns empty string when household type is Single so P2 columns are visually blank rather than showing wrong values.

---

### D — Phase

```
=IF(household_type="Single",
    IF(A{R}>=p1_retire_year, "Retired", "Working"),
    IF(AND(A{R}>=p1_retire_year, A{R}>=p2_retire_year), "Retired",
        IF(OR(A{R}>=p1_retire_year, A{R}>=p2_retire_year), "Transition", "Working")))
```

**Purpose:** Lifecycle phase for this year. Three states: Working (both employed), Transition (one retired, one still working), Retired (both retired). Used by income, contribution, and spending columns to switch behavior at the right time.

**Note:** Phase drives whether spending is modeled (zero during Working phase) and whether contributions are active.

---

### E — Equity Alloc %

```
=IF(A{R} >= glide_transition_year, post_retire_equity_pct, pre_retire_equity_pct)
```

**Purpose:** The equity/bond split for this year's portfolio return calculation. Steps from pre-retirement allocation (default 80%) to post-retirement allocation (default 60%) in the glide transition year. This is a **step change, not a gradual taper** — the full post-retirement allocation applies from the transition year onward.

---

### F — Random Equity Return

```
=NORM.INV(RAND(), equity_mean, equity_stdev)
```

**Purpose:** Draws a random annual equity return from a normal distribution with the configured mean and standard deviation. Each press of F9 generates a new draw. In the simulation Data Table, Excel recalculates this for each trial.

**⚠ Warning:** This uses `RAND()` which is volatile — it recalculates on every worksheet change. The spreadsheet must be kept on manual calculation (Ctrl+F9) to prevent constant recalculation.

---

### G — Random Bond Return

```
=NORM.INV(RAND(), bond_mean, bond_stdev)
```

**Purpose:** Same as F but for bonds. Independent draw — equity and bond returns are not correlated in the parametric engine.

---

### H — Blended Return

```
=E{R} * F{R} + (1 - E{R}) * G{R}
```

**Purpose:** Weighted average of equity and bond returns using this year's allocation. This is the return applied to the entire portfolio. Used to calculate investment return (U) and to trigger spending flexibility in the following year.

---

### I — Random Inflation

```
=NORM.INV(RAND(), inflation_mean, inflation_stdev)
```

**Purpose:** Draws a random annual CPI inflation rate from a normal distribution. Used to build the cumulative inflation index (J) which drives all inflation-adjusted values.

---

### J — Inflation Index

```
Row 2:      =1 + I2
Row 3+:     =J{R-1} * (1 + I{R})
```

**Purpose:** Cumulative inflation multiplier since the start of the simulation. Starts at `1 + first_year_inflation`. Every inflation-adjusted amount (spending, SS benefits, standard deduction) is multiplied by J to convert from base-year dollars to nominal dollars for that year.

**⚠ Warning:** All inflation-sensitive values must use `J[t]` ratios, not repeated multiplication by annual rates. Using annual rates compounds errors over long horizons.

---

### K — Income P1

```
Row 2:      =IF(A2>=p1_retire_year, 0,
                IF(A2>=p1_glide_year, p1_reduced_income, p1_gross_income))

Row 3+:     =IF(A{R}>=p1_retire_year, 0,
                IF(A{R}>=p1_glide_year,
                    p1_reduced_income * ((1+p1_raise_pct)^(A{R}-current_year)),
                    p1_gross_income   * ((1+p1_raise_pct)^(A{R}-current_year))))
```

**Purpose:** Person 1's gross employment income for the year. Zero after retirement year. Applies glide-path reduced income if configured. Grows at `p1_raise_pct` compounded from `current_year` — note the first row uses the base amount with no growth (year 0), subsequent rows apply compound growth.

**Note:** The raise applies to both normal and glide-path income, meaning even the reduced part-time income grows with raises over time.

---

### L — Income P2

```
Row 2:      =IF(household_type="Single", 0,
                IF(A2>=p2_retire_year, 0,
                    IF(A2>=p2_glide_year, p2_reduced_income, p2_gross_income)))

Row 3+:     Same pattern as K with p2 named ranges
```

**Purpose:** Person 2's gross income. Identical logic to K. Returns 0 for Single households entirely.

---

### M — 401k Contrib (Employee)

```
=K{R} * p1_401k_pct + IF(household_type="Couple", L{R} * p2_401k_pct, 0)
```

**Purpose:** Combined employee 401k contributions from both persons. Each person's contribution is their gross income multiplied by their contribution percentage. Automatically stops when income goes to zero at retirement (since K and L return 0 post-retirement).

---

### N — 401k Contrib (Employer)

```
=MIN(K{R}*p1_401k_pct, K{R}*p1_match_cap) * p1_match_pct
 + IF(household_type="Couple", MIN(L{R}*p2_401k_pct, L{R}*p2_match_cap) * p2_match_pct, 0)
```

**Purpose:** Employer match contributions. The match is calculated as: `employee_contribution_capped_at_match_cap × match_rate`. The cap is expressed as a fraction of salary (e.g. 0.04 = match up to 4% of salary). If the employee contributes less than the cap, the match is on the actual contribution.

---

### O — IRA Contributions

```
=IF(A{R} < p1_retire_year, p1_ira_contrib, 0)
 + IF(AND(household_type="Couple", A{R} < p2_retire_year), p2_ira_contrib, 0)
```

**Purpose:** Annual traditional IRA contributions, active only during working years. Flat dollar amounts (not income-based). Each person's contributions stop independently at their own retirement year.

---

### P — Roth Contributions

```
=IF(A{R} < p1_retire_year, p1_roth_contrib, 0)
 + IF(AND(household_type="Couple", A{R} < p2_retire_year), p2_roth_contrib, 0)
```

**Purpose:** Annual Roth IRA contributions. Same structure as O. Flat dollar amounts, stop at retirement.

---

### Q — Brokerage Contrib

```
=IF(D{R} = "Retired", 0, brokerage_contrib)
```

**Purpose:** Annual taxable brokerage contributions. Active during Working and Transition phases, stops at full retirement. Uses Phase (D) rather than individual retirement years — stops when both are retired.

---

### R — RSU Deposit

*(Formula reads from Stock Schedule sheet)*

**Purpose:** Net proceeds from RSU vesting events deposited to the brokerage account in the applicable year. Pulls from the Stock Schedule sheet's unvested lot calculations — shares that vest in a given year, after tax withholding, flow into the taxable brokerage.

---

### S — Total Contributions

```
=M{R} + N{R} + O{R} + P{R} + Q{R} + R{R}
```

**Purpose:** Sum of all contributions in the year across all account types. Added to the portfolio in the Portfolio End calculation (AI). Represents new money flowing in before investment returns are applied.

---

### T — Portfolio (Start)

```
Row 2:      =p1_401k_bal + p2_401k_bal + p1_trad_ira_bal + p2_trad_ira_bal
             + p1_roth_bal + p2_roth_bal + brokerage_bal

Row 3+:     =AI{R-1}
```

**Purpose:** Total portfolio value at the start of the year. Row 2 initializes from the sum of all starting account balances from Inputs. All subsequent rows carry forward the prior year's ending portfolio value. This means the simulation models pre-retirement years (2026, 2027) explicitly with contributions and returns before retirement begins.

**⚠ Warning:** The simulation starts from `current_year` using actual 2026 balances and models each year in sequence. Do NOT skip pre-retirement years or start from a projected retirement-year balance — doing so will understate the starting portfolio at retirement by the value of contributions and returns during working years.

---

### U — Investment Return

```
=T{R} * H{R}
```

**Purpose:** Dollar return on the portfolio for the year. Applies the blended return (H) to the starting portfolio value (T). Simple multiplication — no compounding within the year, no distinction between account types for return calculation at this level. The blended return is applied to the total portfolio, not per account.

---

### V — SS P1

```
=IF(A{R} < p1_ss_start_year, 0,
    p1_ss_benefit * (J{R} / J[p1_ss_start_year]) ^ ss_cola_effectiveness)
```

**Purpose:** Person 1's Social Security benefit for the year, zero before the claim year. Grows with inflation from the start year using the COLA effectiveness dampening formula. `p1_ss_benefit` is the annual benefit in today's dollars as shown on the SSA statement — it is NOT pre-inflated to the start year.

**⚠ Warning:** The exponent `^ ss_cola_effectiveness` applies to the **cumulative inflation ratio**, not the annual rate. At 75% effectiveness, SS purchasing power erodes significantly over a 25-year horizon vs 100%. Implementing this as `benefit × (1 + inflation × effectiveness)` is wrong.

---

### W — SS P2

```
Same structure as V using p2 named ranges
```

**Purpose:** Person 2's Social Security benefit. Returns 0 for Single households.

---

### X — Pension P1

```
=IF(A{R} < p1_pension_start_year, 0,
    IF(p1_pension_cola="Yes",
        p1_pension_amount * (J{R} / J[p1_pension_start_year]),
        p1_pension_amount))
```

**Purpose:** Person 1's pension income. If COLA-enabled, grows with full inflation from the pension start year (effectiveness = 1.0, unlike SS). If not COLA-enabled, flat nominal amount every year — no inflation adjustment at all.

---

### Y — Pension P2

Same structure as X using p2 named ranges.

---

### Z — Annuity

```
=IF(A{R} < annuity_start_year, 0,
    IF(annuity_cola="Yes",
        annuity_amount * (J{R} / J[annuity_start_year]),
        annuity_amount))
```

**Purpose:** Annuity income. Same COLA logic as pension — either full CPI tracking or flat nominal. The spreadsheet uses a single `annuity_taxable_frac` applied uniformly; it does not model exclusion ratios for non-qualified annuities.

---

### AA — Additional Income

```
=IF(AND(A{R}>=stream1_start_year, OR(stream1_end_year=0, A{R}<=stream1_end_year)),
    stream1_amount * IF(stream1_infl_adj="Yes", J{R}, 1), 0)
+ IF(AND(A{R}>=stream2_start_year, OR(stream2_end_year=0, A{R}<=stream2_end_year), stream2_amount>0),
    stream2_amount * IF(stream2_infl_adj="Yes", J{R}, 1), 0)
+ IF(AND(A{R}>=stream3_start_year, OR(stream3_end_year=0, A{R}<=stream3_end_year), stream3_amount>0),
    stream3_amount * IF(stream3_infl_adj="Yes", J{R}, 1), 0)
```

**Purpose:** Up to 3 configurable additional income streams (consulting, rental income, part-time work, etc.). Each has a start year, optional end year (0 = no end), and an inflation-adjustment toggle. When inflation-adjusted, the amount is multiplied by the cumulative inflation index J.

**Note:** `stream1_end_year=0` means the stream runs forever. All three streams are summed into a single column.

---

### AB — Total Fixed Income

```
=V{R} + W{R} + X{R} + Y{R} + Z{R} + AA{R}
```

**Purpose:** Sum of all guaranteed income sources: SS (both), pension (both), annuity, and additional income streams. This is the income floor — money that arrives regardless of portfolio performance. **RMDs are NOT included here** — they appear in AO as a tax event, not as income.

---

### AC — Adj. Spending (Base)

```
Row 2:      =IF(A2>plan_end_year, 0,
                IF(D2="Working", 0,
                    base_spending * J2
                    * IF(A2>=spending_phasedown_year, 1-spending_phasedown_pct, 1)))

Row 3+:     =IF(A{R}>plan_end_year, 0,
                IF(D{R}="Working", 0,
                    base_spending * J{R}
                    * IF(A{R}>=spending_phasedown_year, 1-spending_phasedown_pct, 1)
                    * IF(H{R-1}-I{R-1}<0, 1-spending_flexibility, 1)))
```

**Purpose:** Inflation-adjusted base retirement spending. Zero during Working phase (no retirement spending while employed) and zero beyond the planning horizon.

**Three adjustments applied in sequence:**
1. **Inflation:** `base_spending × J[t]` converts today's dollars to nominal
2. **Phase-down:** permanent spending reduction at `spending_phasedown_year` (models reduced activity in later retirement)
3. **Flexibility:** temporary reduction when prior year's real return was negative (`H[t-1] - I[t-1] < 0`)

**⚠ Warning — Spending flexibility is LAGGED:** The check `H{R-1}-I{R-1}<0` looks at the **prior year's** real return. Row 2 (first year) has no prior year so no flexibility reduction applies — this is correct. Row 3+ applies flexibility based on the previous row's return.

**⚠ Warning — Non-compounding:** Two consecutive bad years do NOT stack. Each year independently checks only the immediately prior year.

**⚠ Warning — Healthcare excluded:** Flexibility reduction applies to base spending only. Column AD (healthcare) is never reduced.

---

### AD — Healthcare Cost

```
=IF(A{R} > plan_end_year, 0,
    IF(A{R} >= healthcare_start_year,
        healthcare_cost * (1 + healthcare_inflation)^(A{R} - healthcare_start_year),
        0))
```

**Purpose:** Annual healthcare costs compounding at their own dedicated inflation rate, which is typically higher than general CPI (default 6.5%). Zero before `healthcare_start_year` and zero beyond the planning horizon.

**⚠ Warning:** Healthcare uses an **absolute rate** in the parametric engine — not general inflation plus a premium. The historical engine uses a different formula (CPI path + premium spread). These two are intentionally different.

---

### AE — Total Spending

```
=AC{R} + AD{R}
```

**Purpose:** Total retirement spending for the year — base spending plus healthcare. This is what needs to be funded from guaranteed income and/or portfolio withdrawals.

---

### AF — Portfolio Gap

```
Row 2:      =MAX(AE2 + AO2 - AB2 - IF(use_cash_bucket="Yes", starting_cash_bucket, 0), 0)

Row 3+:     =MAX(AE{R} + AO{R} - AB{R}
                 - IF(use_cash_bucket="Yes", AS{R-1}*(1+surplus_reinvestment_rate), 0),
                 0)
```

**Purpose:** The amount that must be withdrawn from the invested portfolio after all other sources are exhausted. Calculated as:

`gap = total_spending + tax_on_guaranteed_income − fixed_income − available_cash_reserve`

Floored at zero — cannot be negative.

**⚠ Warning — Tax on guaranteed income is included in the gap:** AO (taxes owed on SS/pension/annuity/RMDs) is added to spending before subtracting income. The portfolio must fund the tax bill, not just spending. Omitting AO from the gap is a major source of systematic optimism.

**⚠ Warning — Cash reserve offsets the gap:** The available cash reserve (prior year's bucket × (1 + rate)) reduces the gap before the portfolio is touched. Row 2 uses `starting_cash_bucket` directly. Row 3+ uses the prior year's ending bucket with one year of return.

---

### AG — Tax on Withdrawal

```
=MIN(AR{R}, AM{R}) * cap_gains_rate
 + MAX(AP{R} - AN{R}, 0) * effective_income_tax_rate
```

**Purpose:** Total tax owed on portfolio withdrawals. Two components:

1. **Capital gains tax:** `MIN(taxable_withdrawal, taxable_balance) × cap_gains_rate` — the entire taxable withdrawal is treated as a gain (no cost basis tracking; see AO note)
2. **Income tax on tax-deferred withdrawal above RMD:** `MAX(tax_deferred_withdrawal - RMD, 0) × effective_income_tax_rate` — the RMD portion is already taxed in AO, so only the excess above RMD is taxed here

**⚠ Warning — No cost basis tracking:** The spreadsheet assumes 100% of any taxable brokerage withdrawal is a capital gain. There is no gain fraction calculation. Implementing partial-gain taxation will produce different (lower) tax results than the spreadsheet.

**⚠ Warning — RMD already taxed in AO:** The RMD amount (AN) is subtracted from AP before applying income tax in AG. If the app taxes the full AP without subtracting AN, it double-counts RMD taxes.

---

### AH — Net Withdrawal

```
=AP{R} + AQ{R} + AR{R} + AG{R}
```

**Purpose:** Total cash leaving the portfolio: tax-deferred withdrawal + Roth withdrawal + taxable withdrawal + all taxes on those withdrawals. This is the amount subtracted from the portfolio in AI.

**Note:** Taxes are included in the withdrawal, not separate — the portfolio balance decreases by the gross withdrawal including the tax payment.

---

### AI — Portfolio (End)

```
=MAX(T{R} + U{R} + S{R} - AH{R}, 0)
```

**Purpose:** Ending portfolio value for the year. Start balance + investment return + contributions − net withdrawal (including taxes). Floored at zero — portfolio cannot go negative.

**Note:** This is the total portfolio across all account types combined. Individual account balances are tracked separately in AK/AL/AM.

---

### AJ — Depleted?

```
=IF(AI{R} = 0, 1, 0)
```

**Purpose:** Flag indicating the portfolio reached zero this year. Binary 1/0. The simulation Data Table captures the first year this becomes 1 to determine depletion year.

---

### AK — Tax-Deferred Balance

```
Row 2:      =p1_401k_bal + p2_401k_bal + p1_trad_ira_bal + p2_trad_ira_bal

Row 3+:     =MAX((AK{R-1} + AK{R-1}/MAX(T{R-1},1)*U{R-1} + M{R-1}+N{R-1}+O{R-1} - AP{R-1})
                 * (AI{R-1}>0), 0)
```

**Purpose:** Running balance of all tax-deferred accounts (401k + traditional IRA combined). Each year: prior balance + proportional investment return + 401k and IRA contributions − tax-deferred withdrawal.

**Proportional return:** `AK/MAX(T,1) × U` applies the portfolio's dollar return to the tax-deferred sub-balance proportionally. The `MAX(T,1)` prevents division by zero when total portfolio is zero.

**Depletion zero-lock:** `× (AI{R-1}>0)` zeroes the balance if the prior year's total portfolio was depleted, preventing phantom balances after depletion.

---

### AL — Roth Balance

```
Row 2:      =p1_roth_bal + p2_roth_bal

Row 3+:     =MAX((AL{R-1} + AL{R-1}/MAX(T{R-1},1)*U{R-1} + P{R-1} - AQ{R-1})
                 * (AI{R-1}>0), 0)
```

**Purpose:** Running Roth balance. Same proportional return logic as AK. Grows with Roth contributions (P), drawn down by Roth withdrawals (AQ). Tax-free on withdrawal.

---

### AM — Taxable Balance

```
Row 2:      =brokerage_bal

Row 3+:     =MAX((AM{R-1} + AM{R-1}/MAX(T{R-1},1)*U{R-1} + Q{R-1}+R{R-1} - AR{R-1})
                 * (AI{R-1}>0), 0)
```

**Purpose:** Running taxable brokerage balance. Grows with brokerage contributions (Q) and RSU deposits (R), drawn down by taxable withdrawals (AR). Investment return applied proportionally.

---

### AN — RMD Amount

```
=IF(B{R} >= rmd_start_age,
    AK{R} / MAX(52.7 - 0.365 * B{R}, 2),
    0)
```

**Purpose:** Required Minimum Distribution for the year. Applied to the tax-deferred balance (AK) using an approximation of the IRS Uniform Lifetime Table.

**IRS table approximation:** `52.7 - 0.365 × age` is a linear fit to the published divisors. It approximates the actual table within ~0.5 years for ages 73–95. The `MAX(..., 2)` floor prevents division by an extremely small number at very advanced ages.

**⚠ Warning:** RMDs are calculated on the tax-deferred balance at the START of the year (AK for current row, which is the end-of-prior-year balance). If the app uses end-of-year balance, RMDs will be slightly different.

---

### AO — Tax on Guaranteed Income

```
=MAX(
    (V{R}*ss_taxable_frac + W{R}*ss_taxable_frac
     + X{R}*pension_taxable_frac + Y{R}*pension_taxable_frac
     + Z{R}*annuity_taxable_frac
     + AN{R})
    - standard_deduction * J{R},
    0
) * effective_income_tax_rate
```

**Purpose:** Income tax owed on all guaranteed income sources plus RMDs for the year. This is the tax bill that must be funded separately from spending.

**Components:**
- SS (both persons) at configurable taxable fraction (default 85%)
- Pension (both) at configurable taxable fraction (default 100%)
- Annuity at configurable taxable fraction (default 100%)
- RMD amount — forced to be taxable regardless of whether portfolio gap exists
- Minus inflation-indexed standard deduction: `standard_deduction × J[t]`
- Floored at zero (cannot be negative tax)
- Multiplied by effective income tax rate

**⚠ Warning — RMD is in this formula:** The RMD (AN) is part of the taxable income base here. This is why AG taxes only `AP - AN` (withdrawal above RMD) — the RMD's tax is already captured in AO. Double-counting RMD taxation between AO and AG is a major error.

**⚠ Warning — Standard deduction is inflation-indexed:** `standard_deduction × J[t]` grows with inflation each year. Using the nominal base amount without J will overstate taxes in later years.

---

### AP — Withdrawal (Tax-Deferred)

```
=MAX(AN{R},
     MIN(AK{R},
         AN{R} + MAX(AF{R} - MIN(AM{R}, AF{R}), 0) / (1 - effective_income_tax_rate)))
```

**Purpose:** Amount withdrawn from tax-deferred accounts (401k + IRA). This is the most complex formula in the sheet.

**Logic decomposed:**
1. `MIN(AM{R}, AF{R})` — how much of the gap can be covered by taxable accounts (capped at taxable balance)
2. `MAX(AF{R} - MIN(AM{R}, AF{R}), 0)` — remaining gap after taxable accounts are exhausted
3. `/ (1 - effective_income_tax_rate)` — **gross-up**: if you need $X net, you must withdraw $X / (1-rate) to have $X after tax
4. `AN{R} + grossed_up_remaining` — RMD plus the grossed-up remaining need
5. `MIN(AK{R}, ...)` — cannot withdraw more than the account balance
6. `MAX(AN{R}, ...)` — **RMD floor**: even if spending is fully covered by other sources, the RMD must still be taken

**⚠ Warning — Withdrawal order:** Taxable accounts (AM) are drawn first. Only the gap remaining after taxable is grossed up from tax-deferred. The full gap is NOT grossed up — only the tax-deferred portion.

---

### AQ — Withdrawal (Roth)

```
=MIN(AL{R},
     MAX(AF{R} - MIN(AM{R}, AF{R}) - MAX(AP{R}-AN{R}, 0)*(1-effective_income_tax_rate), 0))
```

**Purpose:** Amount withdrawn from Roth accounts. Drawn only after taxable and tax-deferred are exhausted.

**Logic:** The net tax-deferred withdrawal available (after tax) is `MAX(AP - AN, 0) × (1 - rate)` — the gross withdrawal above RMD, net of tax. The Roth fills any remaining gap. No gross-up needed (Roth withdrawals are tax-free).

---

### AR — Withdrawal (Taxable)

```
=MIN(AM{R}, AF{R} / (1 - cap_gains_rate))
```

**Purpose:** Amount withdrawn from taxable brokerage. First in the withdrawal sequence.

**Gross-up:** `AF / (1 - cap_gains_rate)` grosses up the gap for capital gains tax — if you need $X net and pay `cap_gains_rate` on everything, you must withdraw `$X / (1 - rate)`. Capped at the taxable account balance.

**⚠ Warning — 100% gain assumption:** The formula treats the entire withdrawal as a capital gain. There is no `gain_fraction = (balance - cost_basis) / balance` calculation. Cost basis is not tracked anywhere in the spreadsheet.

---

### AS — Cash Bucket

```
Row 2:      =IF(use_cash_bucket="Yes",
                MAX(starting_cash_bucket + AB2 - AE2 - AO2, 0),
                0)

Row 3+:     =IF(use_cash_bucket="Yes",
                MAX(AS{R-1}*(1+surplus_reinvestment_rate) + (AB{R} - AE{R} - AO{R}), 0),
                0)
```

**Purpose:** Running balance of the cash reserve. Accumulates surplus guaranteed income (when income exceeds spending + taxes) and earns a conservative return rate. Drawn down when income falls short before the portfolio is touched.

**Surplus/deficit:** `AB - AE - AO` = fixed income − total spending − tax on guaranteed income. Positive = surplus added to bucket. Negative = deficit drawn from bucket. Bucket is floored at zero.

**Row 2:** Seeds the bucket with `starting_cash_bucket` (pre-funded amount from Inputs) plus first-year surplus.

**⚠ Warning — RMDs do NOT flow to the cash bucket:** RMDs increase taxes (AO) and reduce the surplus, but the RMD cash itself goes through AP (the withdrawal column) and out of the portfolio. It is not deposited to the cash bucket.

**⚠ Warning — Cash bucket interest is not taxed:** The `surplus_reinvestment_rate` return on the bucket is not included in taxable income. This is a known simplification.

---

## Sheet: Single Run (Historical)

Identical structure to the parametric Single Run with two differences:

### F — Hist. Equity Return / G — Hist. Bond Return

```
=INDEX(hist_equity_returns, AK{R})
=INDEX(hist_bond_returns, AK{R})
```

**Purpose:** Instead of drawing from a normal distribution, looks up actual historical returns from the `hist_equity_returns` and `hist_bond_returns` named ranges (the Historical Data sheet) at the index determined by AK (Block Index).

### AK — Block Index (Historical only)

```
Row 2:              =INT(RAND() * COUNT(hist_equity_returns)) + 1

Row 3+ (new block): =IF(MOD(ROW()-2, bootstrap_block_length)=0,
                        INT(RAND() * COUNT(hist_equity_returns)) + 1,
                        AK{R-1})

Row 3+ (same block): =AK{R-1}
```

**Purpose:** Determines which historical year's data to use for this row. The bootstrap works by picking a random starting index, using it for `bootstrap_block_length` consecutive rows (default 5), then picking a new random index.

**Mechanism:** `MOD(ROW()-2, bootstrap_block_length)=0` is true every 5 rows (at row 2, 7, 12...), triggering a new random block. Between block boundaries, the index carries forward from the prior row.

**⚠ Warning — Index bounds:** The random index is `INT(RAND() × COUNT) + 1`. With 97 years of data and block length 5, the index can be at most 97 — but a block starting at index 94 would try to access indices 94, 95, 96, 97, 98 — and index 98 doesn't exist. The spreadsheet does not explicitly guard against this. A robust implementation should cap the starting index at `total_years - block_length + 1` (i.e. max start index = 93 for 97 years and block length 5).

### AD — Healthcare Cost (Historical)

```
=IF(A{R} > plan_end_year, 0,
    IF(A{R} >= healthcare_start_year,
        healthcare_cost * J{R} * (1 + healthcare_premium)^(A{R} - healthcare_start_year),
        0))
```

**Purpose:** Healthcare in the historical engine uses the bootstrapped CPI path (J) as the base, plus the `healthcare_premium` spread above CPI. This ensures healthcare inflation is consistent with the rest of the historical simulation — all inflation-sensitive values respond to the same bootstrapped CPI sequences.

**⚠ Warning — Different formula from parametric:** The parametric engine uses `(1+healthcare_inflation_rate)^n` (absolute rate). The historical engine uses `J{R} × (1+healthcare_premium)^n` (CPI path + spread). These produce different results by design. Do not use the parametric formula in the historical engine.

### AF — Portfolio Gap (Historical column letters differ)

In the Historical sheet, column letters shift because the Block Index column (AK) is inserted. The Portfolio Gap formula is otherwise identical in logic — it references the historical sheet's equivalents of AE (total spending), AP (tax on guaranteed income), AB (total fixed income), and AT (cash bucket).

---

## Sheet: Results

Summary statistics dashboard. All values read from the Simulation data tables via named ranges.

| Formula | Purpose |
|---|---|
| `=COUNTIF(trial_balances, ">0") / num_trials` | Parametric success rate — fraction of trials ending with balance > 0 |
| `=PERCENTILE(trial_balances, 0.5)` | Median ending balance across all trials |
| `=PERCENTILE(trial_balances, 0.1)` | 10th percentile (bad scenario) |
| `=PERCENTILE(trial_balances, 0.25)` | 25th percentile |
| `=PERCENTILE(trial_balances, 0.75)` | 75th percentile |
| `=PERCENTILE(trial_balances, 0.9)` | 90th percentile (good scenario) |
| `=AVERAGE(trial_balances)` | Mean ending balance |
| `=MIN(trial_balances)` | Minimum ending balance |
| `=MAX(trial_balances)` | Maximum ending balance |
| `=COUNTIF(hist_trial_balances, ">0") / num_trials` | Historical bootstrap success rate |
| `=COUNTIF(trial_balances, "<="&A{R}) / num_trials` | Cumulative distribution % for histogram bins |
| `=COUNTIF(trial_balances,"<="&A{R}) - COUNTIF(trial_balances,"<="&A{R-1})` | Frequency count for each histogram bin |
| `=NOW()` | Last calculated timestamp |
| `=inflation_source` | Displays current inflation mode setting |

---

## Sheet: Results Detail

Visual analysis sheet. Reads from both Simulation sheets and Single Run.

| Formula | Purpose |
|---|---|
| `=COUNTIFS(trial_depletion_year,">="&YYYY, trial_depletion_year,"<="&YYYY+2)` | Count of trials that depleted within each 3-year age bin for failure timing histogram |
| `=COUNTIF(trial_depleted, 1)` | Total failed trials |
| `='Single Run'!B{R}` | P1 age for single-run time series chart |
| `='Single Run'!AI{R}` | Ending portfolio for single-run time series chart |
| `='Single Run'!AS{R}` | Cash bucket balance for single-run time series chart |
| `='Single Run'!AB{R}` | Total fixed income for single-run time series chart |
| `='Single Run'!AE{R}` | Total spending for single-run time series chart |

---

## Sheet: Inputs

Mostly hardcoded values. Key derived/formula cells:

| Formula | Purpose |
|---|---|
| `=DATEDIF(B6, TODAY(), "Y")` | Person 1 current age derived from birth date |
| `=IF(household_type="Single","N/A", DATEDIF(B7,TODAY(),"Y"))` | Person 2 current age, suppressed for Single |
| `=MAX(B12, B13)` | Plan end year = later of P1 and P2 plan-through years |
| `='Stock Schedule'!N16` | Net vested stock proceeds pulled from Stock Schedule |
| `='Stock Schedule'!G26` | Unvested net cash pulled from Stock Schedule |
| `=Results!F20` | SS COLA effectiveness — editable on Results, stored here |
| `=Results!C17` | Equity mean — editable on Results Quick Inputs |
| `=INDEX(retirement_budget!B21:E21, MATCH(Results!I23,...)) * 12` | Annual base spending from budget sheet active tier |
| `=INDEX(retirement_budget!B29:E29, MATCH(Results!I23,...)) * 12` | Annual healthcare cost from budget sheet active tier |
| `="Age "&(B10-YEAR(B6)-1)&"→"&(B10-YEAR(B6))&...` | Human-readable retirement age label derived from birth date and retirement year |

---

## Sheet: retirement_budget

Simple aggregation of monthly line items.

| Formula | Purpose |
|---|---|
| `=SUM(C3:C20)` | Essentials subtotal for a given tier |
| `=C21+C29+C38+C43+C45` | Grand total (sum of category subtotals) for a tier |

The four tier columns (What IF, Targeted, Fallback, Lean) use the same formula pattern. The active tier is selected on the Results sheet and pulled into Inputs via INDEX/MATCH.

---

## Sheet: Stock Schedule

Manages vested lots and unvested vest schedule.

### Vested Lots

| Column | Formula | Purpose |
|---|---|---|
| E | `=C{R}*D{R}` | Total cost basis = shares × cost basis per share |
| F | `=liquidation_year` | Planned sale year (single value for all lots) |
| G | `=stock_price` | Assumed sale price per share |
| H | `=C{R}*G{R}` | Gross proceeds = shares × assumed price |
| I | `=H{R}-E{R}` | Capital gain/loss = gross proceeds − cost basis |
| K | `=IF(J{R}="Long", MIN(lt_loss_carryforward, MAX(I{R},0)), 0)` | Long-term loss carryforward applied against gains |
| L | `=MAX(I{R}-K{R}, 0)` | Net taxable gain after carryforward |
| M | `=IF(J{R}="Long", L{R}*ltcg_tax_rate, L{R}*fed_tax_rate)` | Tax owed: LTCG rate for long-term, ordinary rate for short-term |
| N | `=H{R}-M{R}` | Net proceeds after tax |

### Unvested Vest Schedule

| Column | Formula | Purpose |
|---|---|---|
| C | `=IF(I{R}="Yes", 0, ROUND(B{R}*(1-E{R}), 0))` | Net shares after withholding (0 if sell-on-vest=Yes, since proceeds go to brokerage directly) |
| D | `=IF(I{R}="Yes", 0, stock_price)` | Assumed price per share at vest |
| G | `=D{R}*(1-E{R})` | Net cash to brokerage per share after withholding |
| H | `=YEAR(A{R}) - YEAR(p1_birth_date) - IF(...)` | P1 age at vest date (same birth date logic as Single Run column B) |

---

## Sheet: Historical Data

Statistical summary rows at the bottom of the return data (rows 99–106).

| Formula | Purpose |
|---|---|
| `=AVERAGE(B2:B98)` | Mean S&P 500 return 1928–2024 |
| `=STDEV(B2:B98)` | Standard deviation of S&P 500 returns |
| `=COUNT(B2:B98)` | Number of years in dataset (97) |
| `=MAX(B2:B98)` | Maximum single-year return |
| `=MIN(C2:C98)` | Minimum bond return (bonds can go negative) |

These summary statistics are informational only — they do not feed into the simulation. The simulation uses `hist_equity_returns`, `hist_bond_returns`, and `hist_cpi` named ranges which reference the raw data rows directly.

---

## Sheet: Simulation (Data Table)

Only 3 formula cells — the rest is populated by Excel's Data Table engine.

| Formula | Purpose |
|---|---|
| `=final_portfolio_balance` | Named range pointing to Single Run's ending portfolio value. This is the "output cell" the Data Table evaluates for each trial. |
| `=ever_depleted` | Named range pointing to Single Run's depletion flag. Captured per trial. |
| `='Single Run'!B53` | Depletion year from Single Run summary outputs. Captured per trial. |

**How the Data Table works:** Excel recalculates the entire Single Run sheet for each row in the Simulation table, capturing the three output values above. Each recalculation uses new `RAND()` draws, producing a different trial. This is why the sheet must be on manual calculation — automatic recalculation would constantly re-run all 1,000+ trials.

---

## Key Named Ranges Reference

Named ranges used throughout the simulation formulas. All defined on the Inputs sheet unless noted.

| Named Range | Points to | Description |
|---|---|---|
| `current_year` | Inputs!B5 | Starting year of simulation |
| `p1_birth_date` | Inputs!B6 | Person 1 birth date |
| `p2_birth_date` | Inputs!B7 | Person 2 birth date |
| `p1_retire_year` | Inputs!B10 | Person 1 retirement year |
| `p2_retire_year` | Inputs!B11 | Person 2 retirement year |
| `plan_end_year` | Inputs!B14 | Last year of simulation (MAX of both plan-through years) |
| `p1_gross_income` | Inputs!B19 | Person 1 current annual salary |
| `p2_gross_income` | Inputs!B20 | Person 2 current annual salary |
| `equity_mean` | Results!C17 | Equity return mean (editable on Results) |
| `equity_stdev` | Results!C18 | Equity return std dev |
| `bond_mean` | Results!C19 | Bond return mean |
| `bond_stdev` | Results!C20 | Bond return std dev |
| `inflation_mean` | Results!F17 | Inflation mean |
| `inflation_stdev` | Results!F18 | Inflation std dev |
| `effective_income_tax_rate` | Results!I17 | Blended effective income tax rate |
| `spending_flexibility` | Results!I18 | Base spending reduction % after bad year |
| `healthcare_inflation` | Results!F19 | Absolute healthcare inflation rate (parametric) |
| `healthcare_premium` | Inputs!B113 | Healthcare spread above CPI (historical engine) |
| `ss_cola_effectiveness` | Results!F20 | SS COLA effectiveness fraction |
| `cap_gains_rate` | Inputs!B143 | Long-term capital gains rate |
| `standard_deduction` | Inputs!B139 | Base standard deduction (inflation-indexed in simulation) |
| `rmd_start_age` | Inputs!B137 | Age at which RMDs begin |
| `use_cash_bucket` | Results!I20 | 'Yes'/'No' cash bucket toggle |
| `surplus_reinvestment_rate` | Results!I21 | Cash bucket return rate |
| `starting_cash_bucket` | Results!I22 | Pre-funded cash bucket starting balance |
| `base_spending` | Inputs!B108 | Annual base retirement spending (from budget sheet active tier) |
| `healthcare_cost` | Inputs!B109 | Annual healthcare starting cost |
| `bootstrap_block_length` | Inputs!B150 | Years per block in historical bootstrap |
| `hist_equity_returns` | Historical Data!B2:B98 | Raw S&P 500 returns 1928-2024 |
| `hist_bond_returns` | Historical Data!C2:C98 | Raw bond returns 1928-2024 |
| `hist_cpi` | Historical Data!D2:D98 | Raw CPI inflation 1928-2024 |
| `trial_balances` | Simulation!B2:B1001 | Final portfolio balance per trial |
| `trial_depleted` | Simulation!C2:C1001 | Depletion flag per trial |
| `trial_depletion_year` | Simulation!D2:D1001 | Depletion year per trial |
| `hist_trial_balances` | Simulation (Historical)!B2:B1001 | Historical engine trial balances |
| `num_trials` | Inputs!B148 | Number of trials (default 1000) |

---

*End of Formula Reference*
