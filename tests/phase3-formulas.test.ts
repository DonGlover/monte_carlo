// Phase 3 — Unit tests for simulation formula modules

import { describe, it, expect } from 'vitest';
import { buildInflationIndex } from '../src/main/simulation/inflation';
import { ssBenefit, pensionAnnuityBenefit, nonQualifiedExclusion } from '../src/main/simulation/income';
import {
  baseSpending, applySpendingFlexibility, healthcareCost, computeYearSpending,
} from '../src/main/simulation/spending';
import { getDistributionPeriod } from '../src/main/simulation/rmd-table';
import { accountRmd, grossUpTaxDeferred, executeWithdrawals } from '../src/main/simulation/withdrawals';
import { applyReturns, updateCashReserve, totalPortfolioBalance } from '../src/main/simulation/portfolio';
import { applyContributions } from '../src/main/simulation/contributions';
import { FlatRateTaxEngine } from '../src/main/simulation/tax-engine/flat-rate';
import type { AccountState, PersonInput } from '../src/main/simulation/types';

// ── 12.1 Inflation Index ────────────────────────────────────────────────
// Note: J[0] = 1 + inflationRates[0] (spreadsheet convention: J2 = 1 + I2)

describe('buildInflationIndex', () => {
  it('should start at 1 + first inflation rate (spreadsheet convention)', () => {
    const J = buildInflationIndex([0.03, 0.02]);
    expect(J[0]).toBe(1.03);  // J[0] = 1 + 0.03 = 1.03
  });

  it('should compound correctly', () => {
    const J = buildInflationIndex([0.03, 0.02, 0.04]);
    expect(J[0]).toBeCloseTo(1.03, 6);           // 1 + 0.03
    expect(J[1]).toBeCloseTo(1.03 * 1.02, 6);    // 1.03 * 1.02
    expect(J[2]).toBeCloseTo(1.03 * 1.02 * 1.04, 6);  // 1.03 * 1.02 * 1.04
  });

  it('should handle zero inflation', () => {
    const J = buildInflationIndex([0, 0, 0]);
    expect(J[0]).toBe(1.0);   // 1 + 0 = 1
    expect(J[1]).toBe(1.0);   // 1 * 1 = 1
    expect(J[2]).toBe(1.0);   // 1 * 1 = 1
  });

  it('should handle negative inflation', () => {
    const J = buildInflationIndex([-0.01]);
    expect(J[0]).toBeCloseTo(0.99, 6);  // 1 + (-0.01) = 0.99
  });
});

// ── 12.2 SS COLA ────────────────────────────────────────────────────────

describe('ssBenefit', () => {
  it('should apply effectiveness exponent to cumulative ratio', () => {
    // At full effectiveness (1.0), benefit tracks inflation exactly
    const result = ssBenefit(30000, 1.10, 1.0, 1.0);
    expect(result).toBeCloseTo(33000, 0);
  });

  it('should dampen with 0.75 effectiveness', () => {
    // J[t]/J[start] = 1.10, effectiveness = 0.75
    // 30000 * 1.10^0.75
    const result = ssBenefit(30000, 1.10, 1.0, 0.75);
    const expected = 30000 * Math.pow(1.10, 0.75);
    expect(result).toBeCloseTo(expected, 2);
  });

  it('should handle no inflation since start', () => {
    const result = ssBenefit(30000, 1.0, 1.0, 0.75);
    expect(result).toBe(30000);
  });
});

// ── 12.3 Pension/Annuity COLA ───────────────────────────────────────────

describe('pensionAnnuityBenefit', () => {
  it('should return flat amount without COLA', () => {
    const result = pensionAnnuityBenefit(20000, 1.20, 1.0, false, 1.0);
    expect(result).toBe(20000);
  });

  it('should track inflation with COLA', () => {
    const result = pensionAnnuityBenefit(20000, 1.20, 1.0, true, 1.0);
    expect(result).toBeCloseTo(24000, 0);
  });
});

// ── 12.4 Non-Qualified Exclusion ────────────────────────────────────────

describe('nonQualifiedExclusion', () => {
  it('should split payment using exclusion ratio', () => {
    const result = nonQualifiedExclusion(12000, 100000, 200000, 0, 65);
    // exclusion_ratio = 100000/200000 = 0.5
    expect(result.taxFreePortion).toBeCloseTo(6000, 0);
    expect(result.taxablePortion).toBeCloseTo(6000, 0);
    expect(result.newBasisRecovered).toBeCloseTo(6000, 0);
  });

  it('should be 100% taxable after basis fully recovered', () => {
    const result = nonQualifiedExclusion(12000, 100000, 200000, 100000, 65);
    expect(result.taxFreePortion).toBe(0);
    expect(result.taxablePortion).toBe(12000);
  });

  it('should clamp if recovery would exceed basis', () => {
    const result = nonQualifiedExclusion(12000, 100000, 200000, 97000, 65);
    // exclusion would be 6000, but only 3000 remaining
    expect(result.taxFreePortion).toBeCloseTo(3000, 0);
    expect(result.taxablePortion).toBeCloseTo(9000, 0);
    expect(result.newBasisRecovered).toBe(100000);
  });
});

// ── 12.5 Spending Flexibility ───────────────────────────────────────────

describe('applySpendingFlexibility', () => {
  it('should not reduce at t=0 (no prior year)', () => {
    const result = applySpendingFlexibility(50000, 0.15, null);
    expect(result).toBe(50000);
  });

  it('should reduce after negative real return year', () => {
    const result = applySpendingFlexibility(50000, 0.15, -0.05);
    expect(result).toBeCloseTo(42500, 0);
  });

  it('should NOT reduce after positive real return year', () => {
    const result = applySpendingFlexibility(50000, 0.15, 0.03);
    expect(result).toBe(50000);
  });

  it('should NOT compound for consecutive bad years', () => {
    // Two bad years — each independently checks prior year, no stacking
    const year1 = applySpendingFlexibility(50000, 0.15, -0.03);
    expect(year1).toBeCloseTo(42500, 0);
    // Year 2 still gets the same BASE spending reduced, not the reduced amount
    const year2 = applySpendingFlexibility(50000, 0.15, -0.02);
    expect(year2).toBeCloseTo(42500, 0);
  });

  it('should snap back after positive year', () => {
    const result = applySpendingFlexibility(50000, 0.15, 0.01);
    expect(result).toBe(50000);
  });
});

// ── 12.6 Base Spending with Phase-Down ──────────────────────────────────

describe('baseSpending', () => {
  it('should inflate base spending', () => {
    const result = baseSpending(60000, 1.10, null, 0, 2030);
    expect(result).toBeCloseTo(66000, 0);
  });

  it('should apply phase-down after configured year', () => {
    const result = baseSpending(60000, 1.10, 2030, 0.20, 2030);
    expect(result).toBeCloseTo(66000 * 0.80, 0);
  });

  it('should NOT apply phase-down before configured year', () => {
    const result = baseSpending(60000, 1.10, 2035, 0.20, 2030);
    expect(result).toBeCloseTo(66000, 0);
  });
});

// ── 12.7 Healthcare Cost ────────────────────────────────────────────────

describe('healthcareCost', () => {
  it('should compound independently from general inflation', () => {
    const result = healthcareCost(10000, 0.065, 10);
    const expected = 10000 * Math.pow(1.065, 10);
    expect(result).toBeCloseTo(expected, 0);
  });

  it('should return initial at year 0', () => {
    const result = healthcareCost(10000, 0.065, 0);
    expect(result).toBe(10000);
  });
});

// ── 12.6+ Survivor spending drop (sheet AC column) ───────────────────────

describe('computeYearSpending — survivor drop', () => {
  // Signature: (base, healthcare, J, hcInfl, t, phasedownYear, phasedownPct,
  //             survivorDropPct, year, flexibilityPct, priorRealReturn, maxPlanYear)

  it('scales base spending by (1 − drop) when applicable', () => {
    const r = computeYearSpending(100000, 0, 1, 0, 0, null, 0, 0.15, 2028, 0, null, 2050);
    expect(r.totalSpending).toBeCloseTo(85000, 6);
  });

  it('is a no-op at drop = 0', () => {
    const r = computeYearSpending(100000, 0, 1, 0, 0, null, 0, 0, 2028, 0, null, 2050);
    expect(r.totalSpending).toBeCloseTo(100000, 6);
  });

  it('chains after phase-down (sheet order: J × phasedown × drop)', () => {
    // J = 1.2, phase-down 20% at 2028, drop 15% → 100000 × 1.2 × 0.8 × 0.85
    const r = computeYearSpending(100000, 0, 1.2, 0, 0, 2028, 0.20, 0.15, 2028, 0, null, 2050);
    expect(r.totalSpending).toBeCloseTo(81600, 6);
  });

  it('applies before flexibility (drop shrinks the flexibility base too)', () => {
    // 100000 × 0.85 × 0.90 — flexibility triggers on the dropped base
    const r = computeYearSpending(100000, 0, 1, 0, 0, null, 0, 0.15, 2028, 0.10, -0.05, 2050);
    expect(r.totalSpending).toBeCloseTo(76500, 6);
  });

  it('does not touch healthcare', () => {
    const r = computeYearSpending(100000, 5000, 1, 0, 0, null, 0, 0.15, 2028, 0, null, 2050);
    expect(r.healthcareCostAmount).toBeCloseTo(5000, 6);
    expect(r.totalSpending).toBeCloseTo(90000, 6);
  });

  it('returns zeros beyond the planning horizon regardless of drop', () => {
    const r = computeYearSpending(100000, 0, 1, 0, 0, null, 0, 0.15, 2051, 0, null, 2050);
    expect(r.totalSpending).toBe(0);
  });
});

// ── 12.8 Standard Deduction (tested via inflation index) ────────────────

describe('standard deduction indexing', () => {
  it('should grow with inflation index', () => {
    const standardDeductionBase = 35500;
    // J[0] = 1.03, J[1] = 1.03^2, J[2] = 1.03^3
    const J = buildInflationIndex([0.03, 0.03, 0.03]);
    const indexed = standardDeductionBase * J[2];  // J[2] = 1.03^3
    expect(indexed).toBeCloseTo(35500 * Math.pow(1.03, 3), 0);
  });
});

// ── 12.9 RMD ────────────────────────────────────────────────────────────

describe('RMD', () => {
  it('should return correct distribution period for age 73 (IRS table)', () => {
    expect(getDistributionPeriod(73)).toBe(26.5);
  });

  it('should return Infinity for ages below 72', () => {
    expect(getDistributionPeriod(65)).toBe(Infinity);
  });

  it('should calculate RMD correctly using IRS table', () => {
    const rmd = accountRmd(500000, 73);
    expect(rmd).toBeCloseTo(500000 / 26.5, 2);
  });

  it('should return 0 for ages below RMD start', () => {
    const rmd = accountRmd(500000, 65);
    expect(rmd).toBe(0);
  });
});

// ── 12.10 Tax Gross-Up ──────────────────────────────────────────────────

describe('grossUpTaxDeferred', () => {
  it('should gross up for tax', () => {
    // Need $40k net, at 20% tax rate → need $50k gross
    const result = grossUpTaxDeferred(40000, 0.20);
    expect(result).toBeCloseTo(50000, 0);
  });
});

// ── 12.14 Withdrawal Sequencing ─────────────────────────────────────────

describe('executeWithdrawals', () => {
  const makeAccounts = (): AccountState[] => [
    { id: 1, personId: 1, accountType: 'taxable', balance: 100000, costBasis: 60000, equityAllocPct: null, sortOrder: 0 },
    { id: 2, personId: 1, accountType: '401k', balance: 200000, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
    { id: 3, personId: 1, accountType: 'roth_ira', balance: 50000, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
  ];

  it('should withdraw from taxable first', () => {
    const result = executeWithdrawals(
      makeAccounts(), 10000, 0.16, 0.15,
      new Map([[1, 73]]),  // personRmdStartAges
      new Map([[1, 60]]),  // personAges
    );
    // Taxable should be reduced, others untouched
    expect(result.accounts[0].balance).toBeLessThan(100000);
    expect(result.accounts[1].balance).toBe(200000);
    expect(result.accounts[2].balance).toBe(50000);
    expect(result.depleted).toBe(false);
  });

  it('should move to tax-deferred when taxable exhausted', () => {
    const accounts = makeAccounts();
    accounts[0].balance = 0; // taxable emptied
    const result = executeWithdrawals(
      accounts, 20000, 0.16, 0.15,
      new Map([[1, 73]]),  // personRmdStartAges
      new Map([[1, 60]]),  // personAges
    );
    expect(result.accounts[1].balance).toBeLessThan(200000);
    expect(result.taxableIncome).toBeGreaterThan(0);
    expect(result.depleted).toBe(false);
  });

  it('should move to Roth as last resort', () => {
    const accounts = makeAccounts();
    accounts[0].balance = 0;
    accounts[1].balance = 0;
    const result = executeWithdrawals(
      accounts, 20000, 0.16, 0.15,
      new Map([[1, 73]]),  // personRmdStartAges
      new Map([[1, 60]]),  // personAges
    );
    expect(result.accounts[2].balance).toBeLessThan(50000);
    expect(result.depleted).toBe(false);
  });

  it('should mark depleted when all accounts exhausted', () => {
    const accounts = makeAccounts();
    accounts[0].balance = 0;
    accounts[1].balance = 0;
    accounts[2].balance = 0;
    const result = executeWithdrawals(
      accounts, 20000, 0.16, 0.15,
      new Map([[1, 73]]),  // personRmdStartAges
      new Map([[1, 60]]),  // personAges
    );
    expect(result.depleted).toBe(true);
  });

  it('should enforce RMD floor on tax-deferred', () => {
    const accounts = makeAccounts();
    accounts[0].balance = 1000000; // lots in taxable, small gap
    const result = executeWithdrawals(
      accounts, 1000, 0.16, 0.15,
      new Map([[1, 73]]),  // personRmdStartAges
      new Map([[1, 75]]),  // personAges: age 75 → RMD applies
    );
    // RMD should force some withdrawal from tax-deferred even though taxable covers the gap
    // The gap is small, but RMD on $200k at age 75 (period 24.6) ≈ $8,130
    expect(result.accounts[1].balance).toBeLessThan(200000);
    // rmdProceeds > 0 — full RMD proceeds are returned for taxable reinvestment
    // (the RMD tax is charged once via the AO guaranteed-income base, not via
    // a haircut on the proceeds — see withdrawals.ts NOTE)
    expect(result.rmdProceeds).toBeGreaterThan(0);
  });
});

// ── 12.11 Cash Reserve ──────────────────────────────────────────────────

describe('updateCashReserve', () => {
  it('should accumulate surplus', () => {
    const result = updateCashReserve(10000, 0.02, 50000, 40000, 2000, true);
    // withReturn = 10000 * 1.02 = 10200
    // surplus = 50000 - 40000 - 2000 = 8000
    expect(result.cashReserve).toBeCloseTo(10200 + 8000, 0);
    expect(result.portfolioGap).toBe(0);
  });

  it('should draw down for deficit', () => {
    const result = updateCashReserve(10000, 0.02, 30000, 40000, 2000, true);
    // withReturn = 10200
    // surplus = 30000 - 40000 - 2000 = -12000
    // deficit = 12000
    // newReserve = max(10200 - 12000, 0) = 0
    // gap = max(12000 - 10200, 0) = 1800
    expect(result.cashReserve).toBe(0);
    expect(result.portfolioGap).toBeCloseTo(1800, 0);
  });

  it('should always be 0 when disabled', () => {
    const result = updateCashReserve(10000, 0.02, 50000, 40000, 2000, false);
    expect(result.cashReserve).toBe(0);
  });
});

// ── 12.12 Per-Account Returns ───────────────────────────────────────────

describe('applyReturns', () => {
  it('should apply blended return based on allocation', () => {
    const accounts: AccountState[] = [
      { id: 1, personId: 1, accountType: '401k', balance: 100000, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
    ];
    const { accounts: updated, blendedReturn } = applyReturns(
      accounts, 0.10, 0.04, 0.60, false, 0.80,
    );
    // Post-retirement with 60% equity: return = 0.60*0.10 + 0.40*0.04 = 0.076
    expect(updated[0].balance).toBeCloseTo(107600, 0);
    expect(blendedReturn).toBeCloseTo(0.076, 3);
  });

  it('should use pre-retirement alloc when pre-retirement', () => {
    const accounts: AccountState[] = [
      { id: 1, personId: 1, accountType: '401k', balance: 100000, costBasis: 0, equityAllocPct: 0.50, sortOrder: 0 },
    ];
    const { accounts: updated } = applyReturns(
      accounts, 0.10, 0.04, 0.60, true, 0.80,
    );
    // Pre-retirement: uses 0.80 regardless of per-account override
    // return = 0.80*0.10 + 0.20*0.04 = 0.088
    expect(updated[0].balance).toBeCloseTo(108800, 0);
  });

  it('should use per-account override post-retirement', () => {
    const accounts: AccountState[] = [
      { id: 1, personId: 1, accountType: '401k', balance: 100000, costBasis: 0, equityAllocPct: 0.40, sortOrder: 0 },
    ];
    const { accounts: updated } = applyReturns(
      accounts, 0.10, 0.04, 0.60, false, 0.80,
    );
    // Post-retirement with 40% override: return = 0.40*0.10 + 0.60*0.04 = 0.064
    expect(updated[0].balance).toBeCloseTo(106400, 0);
  });
});

// ── 12.15 Pre-Retirement Contributions ─────────────────────────────────

describe('applyContributions', () => {
  it('should apply employer match rate to capped employee deferral', () => {
    const person: PersonInput = {
      id: 1,
      slot: 1,
      birthDate: '1960-01-01',
      retirementYear: 2030,
      planThroughYear: 2050,
      grossSalary: 100000,
      annualRaisePct: 0,
      glidePathYear: null,
      glidePathAmount: null,
      contrib401kPct: 0.05,
      contribEmployerMatchPct: 0.5,
      contribEmployerMatchCap: 0.04,
      contribIra: 0,
      contribRothIra: 0,
      contribTaxable: 0,
      autoEscalationRate: 0,
      contribTargetAccountId: null,
      rmdStartAge: 75, // born 1960 → IRS-derived (unused by this test)
    };

    const accounts: AccountState[] = [
      { id: 1, personId: 1, accountType: '401k', balance: 0, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
    ];

    const updated = applyContributions(person, accounts, 2026, 2026);

    // employee = 100000 * 5% = 5000
    // employer = MIN(5000, 100000 * 4%) * 50% = 2000
    // total contribution to 401k = 7000
    expect(updated[0].balance).toBeCloseTo(7000, 6);
  });
});

// ── Tax Engine ──────────────────────────────────────────────────────────

describe('FlatRateTaxEngine', () => {
  it('should compute flat rate tax', () => {
    const engine = new FlatRateTaxEngine(0.16, 0.15, 0);
    const result = engine.calculate({
      grossIncome: 100000,
      ssIncome: 0,
      pensionIncome: 0,
      annuityTaxablePortion: 0,
      rmds: 0,
      standardDeduction: 35500,
      taxableGains: 0,
      year: 2026,
      inflationIndex: 1.0,
    });
    // (100000 - 35500) * 0.16 = 10320
    expect(result.taxOwed).toBeCloseTo(10320, 0);
  });

  it('should add capital gains tax', () => {
    const engine = new FlatRateTaxEngine(0.16, 0.15, 0);
    const result = engine.calculate({
      grossIncome: 50000,
      ssIncome: 0,
      pensionIncome: 0,
      annuityTaxablePortion: 0,
      rmds: 0,
      standardDeduction: 35500,
      taxableGains: 10000,
      year: 2026,
      inflationIndex: 1.0,
    });
    // income tax = (50000 - 35500) * 0.16 = 2320
    // gains tax = 10000 * 0.15 = 1500
    expect(result.taxOwed).toBeCloseTo(3820, 0);
  });

  it('should not tax below standard deduction', () => {
    const engine = new FlatRateTaxEngine(0.16, 0.15, 0);
    const result = engine.calculate({
      grossIncome: 20000,
      ssIncome: 0,
      pensionIncome: 0,
      annuityTaxablePortion: 0,
      rmds: 0,
      standardDeduction: 35500,
      taxableGains: 0,
      year: 2026,
      inflationIndex: 1.0,
    });
    expect(result.taxOwed).toBe(0);
  });
});

// ── Portfolio Total ─────────────────────────────────────────────────────

describe('totalPortfolioBalance', () => {
  it('should sum all positive balances', () => {
    const accounts: AccountState[] = [
      { id: 1, personId: 1, accountType: '401k', balance: 100000, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
      { id: 2, personId: 1, accountType: 'roth_ira', balance: 50000, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
      { id: 3, personId: 1, accountType: 'taxable', balance: -100, costBasis: 0, equityAllocPct: null, sortOrder: 0 },
    ];
    expect(totalPortfolioBalance(accounts)).toBe(150000);
  });
});
