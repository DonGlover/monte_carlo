# Monte Carlo Retirement Simulator

A Windows desktop application for retirement scenario planning using Monte Carlo simulation. It answers one question:

> Given your household's current assets, income streams, and spending plan, what is the probability that your money lasts through your planning horizon?

The app runs thousands of simulated retirement paths with random market returns and inflation. The percentage that never run out of money is your **success rate**.

**Stack:** Electron · React · TypeScript · SQLite (better-sqlite3)  
**Platform:** Windows  
**Data:** All data is stored locally. No cloud dependency, no account required.

---

## Documentation

| Document | Description |
|---|---|
| [docs/setup.md](docs/setup.md) | Getting the project running on a new machine |
| [docs/user-guide.md](docs/user-guide.md) | Full feature reference and usage guide |
| [planning/specification.md](planning/specification.md) | Detailed application specification and data model |
| [planning/MonteCarlo-Formula-Reference.md](planning/MonteCarlo-Formula-Reference.md) | Simulation formula derivations |
| [planning/MonteCarlo-Audit-Framework.md](planning/MonteCarlo-Audit-Framework.md) | Validation methodology and audit results |

---

## Key Features

- **Two simulation engines:** Parametric (normal distribution draws) and Historical Bootstrap (Damodaran U.S. market data 1928–2024)
- **Household modeling:** one or two people, multiple accounts per person (401k, IRA, Roth 401k, Roth IRA, taxable brokerage)
- **Income streams:** Social Security, pension, annuity (qualified, non-qualified, and Roth), and other guaranteed income — each with configurable COLA and survivor benefits
- **Non-qualified annuity exclusion ratio** tracking over the life of the simulation
- **RMDs** calculated per-person from IRS SECURE 2.0 rules (based on birth date)
- **Three-tier budget** (Targeted / Fallback / Lean) with in-year spending flexibility
- **Quick Inputs panel** with annotatable assumption notes captured in run history
- **Auditable run history:** every simulation run permanently records a complete snapshot of all inputs used
- **Two-tier input validation:** hard limits prevent logically impossible values; soft limits warn on historically unusual values while allowing overrides

---

## Known Limitations and Modeling Assumptions

This section documents the deliberate simplifications and deferred features in the current version. These are not bugs — they are explicit tradeoffs. Understanding them is important for interpreting results correctly.

### Tax modeling — flat rate only

The current tax engine uses a **flat effective income tax rate** applied to ordinary income above the standard deduction. It does **not** model:

- Progressive federal tax brackets
- The Social Security provisional income formula (which determines what fraction of SS benefits is taxable — the app instead uses a fixed configurable fraction, typically 0.85)
- Roth conversion opportunity detection
- RMD stacking effects on marginal rates (a large RMD can push income into a higher bracket; this is invisible to the flat-rate engine)
- Net Investment Income Tax (3.8% surtax on investment income above the IRMAA threshold)
- Medicare IRMAA surcharges on premiums

**Workaround:** Set your effective income tax rate conservatively — higher than your expected average rate — to roughly compensate for bracket compression in high-income years (e.g., early RMD years or years with large taxable withdrawals). A full bracket-based engine is designed and ready to plug in; it is deferred to a future version.

State income tax is modeled as a flat additional rate on the same ordinary income base. It shares the same limitations as the federal rate.

Capital gains tax is applied as a flat rate on the gain portion of taxable account withdrawals. The app **assumes 100% of a taxable withdrawal represents gain** (i.e., zero cost basis). This is conservative and overstates taxes on accounts with significant embedded basis. The cost basis field is stored per account for a future per-lot refinement.

### Sequence-of-returns risk — parametric engine underestimates it

The parametric engine draws returns independently each year from a fixed normal distribution. It is memoryless: a bad year does not make the next year more or less likely to be bad. Real markets have autocorrelation — bear markets tend to cluster. The historical bootstrap engine preserves this by sampling real multi-year blocks.

**Workaround:** Always run both engines and compare. If the historical engine shows a materially lower success rate, the gap is a direct measure of your exposure to sequence-of-returns risk. Trust the lower number.

### Return correlation across asset classes

Both engines draw equity and bond returns from independent distributions. In reality, equity and bond returns have modest negative correlation (bonds often rise when equities fall). The simulation does not model this correlation.

**Effect:** Slightly underestimates the diversification benefit of a mixed portfolio. The practical impact is small for typical 60/40 to 80/20 allocations.

### No account-level return diversification

All accounts experience the same underlying equity return and bond return in each year. A 60/40 account and a 70/30 account both see the same market; they differ only in how they weight it. Holding multiple accounts does not provide return diversification against market risk in the model.

### Healthcare inflation compounds from day one

The healthcare inflation rate (default 6.5%) is applied starting in year zero of the simulation. It compounds independently of general CPI. Healthcare is the fastest-growing budget line by design. At 6.5%, healthcare costs double roughly every 11 years. This is historically grounded, not conservative — do not reduce it to match general inflation unless you have specific reasons to expect otherwise.

### Spending flexibility is triggered by real return, not portfolio level

The spending flexibility cut is triggered when the prior year's real return (nominal return minus inflation) is negative — not when the portfolio drops below a threshold. A high-inflation year with small nominal gains triggers the cut even if the portfolio balance is healthy. A market recovery restores full spending in the following year regardless of how much the portfolio has recovered in dollar terms.

### Taxable account cost basis

The simulation uses a single aggregate cost basis per taxable account (not per-lot). All shares are assumed to be sold at the account level with a blended cost basis rate. FIFO, LIFO, and specific-lot identification methods are not modeled.

### What the app does not model at all

- Housing equity (home value, mortgage payoff, downsizing proceeds)
- Social Security provisional income (SS taxability fraction is a fixed user input, not dynamically calculated)
- Roth conversions as a planning tool
- Annuity pricing or selection (enter the annuity payout as an income stream)
- Current cashflow tracking
- Estate planning or legacy targets
- Medicare Part B/D IRMAA premium tiers
- Side-by-side scenario comparison view (use run history within a scenario, or duplicate the scenario and compare sidebar badges)

---

## Quick Start

```
npm install
npm start
```

See [docs/setup.md](docs/setup.md) for full setup instructions including native module notes.

---

## Running Tests

```
npm test                # full test suite
npm run audit           # deterministic engine audit
npm run audit:report    # audit with JUnit output
```

The deterministic audit (`tests/audit-deterministic.test.ts`) is the canonical regression guard for the simulation engine. All engine changes must pass it.
