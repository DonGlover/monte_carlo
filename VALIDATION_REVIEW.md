# Input Validation Rules Review

Review and validate all numeric input field constraints before applying system-wide.

## 1. EQUITY ALLOCATION (0-100%)
- `equity_alloc_pct` — Account-level override (post-retirement only)
- `pre_retirement_equity_alloc` — Scenario default (pre-retirement)
- `post_retirement_equity_alloc` — Scenario default (post-retirement)

**Status**: ✅ These are correct (0-100%)

---

## 2. COLA / EFFECTIVENESS (0-1 DECIMAL)
- `cola_effectiveness` — Income stream COLA effectiveness
- `ss_cola_effectiveness` — Social Security COLA effectiveness

**Question**: Are these stored as decimals (0-1) or percentages (0-100) in the DB?
- Currently set to 0-1 with decimal format
- Should these be changed to 0-100% like equity allocation for consistency?

---

## 3. SURVIVOR PERCENTAGE (0-100%)
- `survivor_pct` — Annuity survivor continuation percentage

**Status**: ✅ Correct (0-100%, matches equity allocation fix)

---

## 4. TAX RATES (0-100%)
- `effective_income_tax_rate` — Income tax rate
- `state_income_tax_rate` — State income tax
- `capital_gains_rate` — Capital gains tax

**Status**: ✅ These are correct (0-100%)

**Questions**:
- Are there any realistic upper limits? (e.g., no tax is really 50%+)
- Should we warn if > 40%?

---

## 5. RETURN RATES (-50% to +50%)
- `equity_mean` — Expected equity return
- `bond_mean` — Expected bond return
- `cash_reserve_rate` — Cash reserve interest rate

**Status**: ⚠️ NEEDS DISCUSSION
- Are -50% to +50% the right bounds?
- Historically, equities range -37% to +50%+
- Bonds typically -10% to +15%
- Should we adjust ranges to be more realistic?

---

## 6. INFLATION RATES (0-20%)
- `inflation_mean` — Expected inflation
- `healthcare_inflation_rate` — Healthcare cost inflation

**Status**: ✅ Probably correct
- Normal range: 0-8%
- 20% is unusual but not impossible (historically)
- Should we warn if > 10%?

---

## 7. VOLATILITY / STANDARD DEVIATION (0-50%)
- `equity_stddev` — Equity volatility
- `bond_stddev` — Bond volatility
- `inflation_stddev` — Inflation volatility

**Status**: ⚠️ NEEDS DISCUSSION
- Current range: 0-50%
- Historically: equity ~15-20%, bonds ~6-8%, inflation ~1-3%
- Should we add warnings for unusual values?
- Bond volatility > 15% would be very unusual

---

## 8. SPENDING FLEXIBILITY (0-100%)
- `spending_flexibility_pct` — Percent reduction when markets down

**Status**: ✅ Correct (0-100%)

---

## 9. CURRENCY AMOUNTS (>= 0)
- `balance` — Account balance
- `amount_targeted`, `amount_fallback`, `amount_lean` — Budget amounts
- `cost_basis_per_share` — Stock cost basis
- `assumed_price` — Stock assumed price

**Status**: ✅ Correct (>= 0)

**Questions**:
- Should there be a maximum? (e.g., max account balance = $10 billion?)
- Or leave unlimited?

---

## 10. COUNTS (>= 0)
- `shares` — Number of shares

**Status**: ✅ Correct (>= 0)

---

## 11. YEARS (1900-2100)
- `current_year` — Current year
- `start_year` — Income/stock vesting start year
- `end_year` — Income end year
- `sale_year` — Stock sale year

**Status**: ⚠️ NEEDS DISCUSSION
- Range 1900-2100 is wide
- Should `end_year` allow to be < `start_year`? (Currently allows)
- Should we validate that end_year >= start_year?
- Should current_year be validated against other dates?

---

## MISSING FIELDS TO CONSIDER
Are there other numeric fields we missed?

- RMD start age?
- Stock withholding percentages? (Already has 0-100)
- Annuity expected return?
- Loss carryforward?
- Retirement age?
- Birth dates?

---

## SUMMARY OF DECISIONS NEEDED

1. **COLA fields**: Should they be 0-1 (decimal) or 0-100 (percent)?
2. **Return rates**: Adjust bounds to be more realistic?
3. **Volatility**: Add warnings for unusual values?
4. **Years**: Add validation that end_year >= start_year?
5. **Maximums**: Set realistic maximums for currency amounts?

Please review and let me know your thoughts on each category!
