import { describe, expect, it, beforeAll } from 'vitest';
import { runTrialWithReturns } from '../src/main/simulation/parametric-engine';
import { createTaxEngine } from '../src/main/simulation/tax-engine/factory';
import type { SimulationInput, YearSnapshot } from '../src/main/simulation/types';
import type { SimParams } from '../src/renderer/types/models';

interface DeterministicReturns {
  year: number;
  equityReturn: number;
  bondReturn: number;
  inflation: number;
}

const AUDIT_SEQUENCE: DeterministicReturns[] = [
  { year: 2026, equityReturn: 0.218331, bondReturn: 0.059978, inflation: 0.043157 },
  { year: 2027, equityReturn: 0.046755, bondReturn: 0.0287, inflation: 0.033533 },
  { year: 2028, equityReturn: 0.257537, bondReturn: 0.02136, inflation: 0.025053 },
  { year: 2029, equityReturn: -0.239932, bondReturn: 0.1169, inflation: 0.011483 },
  { year: 2030, equityReturn: 0.157262, bondReturn: 0.151424, inflation: 0.046309 },
  { year: 2031, equityReturn: -0.007593, bondReturn: -0.017312, inflation: 0.01342 },
  { year: 2032, equityReturn: 0.003454, bondReturn: 0.05134, inflation: 0.025751 },
  { year: 2033, equityReturn: 0.035307, bondReturn: 0.148224, inflation: 0.048698 },
];

// Tolerance constants per the audit framework
const DOLLAR_TOLERANCE = 1.0;      // ±$1.00 for dollar amounts
const RATE_TOLERANCE = 0.000001;   // ±0.000001 for rates and indices

function buildAuditSimParams(): SimParams {
  return {
    equity_mean: { value: 0.07, note: null },
    equity_stddev: { value: 0.15, note: null },
    bond_mean: { value: 0.035, note: null },
    bond_stddev: { value: 0.06, note: null },
    inflation_mean: { value: 0.035, note: null },
    inflation_stddev: { value: 0.015, note: null },
    healthcare_inflation_rate: { value: 0.065, note: null },
    // Sheet B115 "Healthcare inflation premium" = 2.5% (premium over CPI on the
    // Historical tab). The engine does not consume this param (healthcare
    // inflates at healthcare_inflation_rate alone in both sources) — kept at
    // the sheet value so the fixture cannot drift into nonsense again.
    healthcare_premium: { value: 0.025, note: null },
    ss_cola_effectiveness: { value: 0.85, note: null },  // sheet B88
    effective_income_tax_rate: { value: 0.16, note: null },
    spending_flexibility_pct: { value: 0.15, note: null },
    survivor_spending_drop: { value: 0.15, note: null },  // sheet Results!I23
    healthcare_premium_vs_cpi: { value: 0.025, note: null },
    cash_reserve_enabled: { value: true, note: null },
    cash_reserve_rate: { value: 0.02, note: null },
    starting_cash_reserve: { value: 0, note: null },
    pre_retirement_equity_alloc: 0.8,
    post_retirement_equity_alloc: 0.6,
    withdrawal_order: 'taxable_traditional_roth',
    rmd_start_age: 73,
    standard_deduction: 35500,
    ss_taxable_fraction: 0.85,
    pension_taxable_fraction: 1.0,
    annuity_taxable_fraction: 1.0,
    capital_gains_rate: 0.15,
    state_income_tax_rate: 0.0,
    spending_phasedown_year: 2038,  // sheet B109 (outside the 2026-2033 audit window)
    spending_phasedown_pct: 0.15,   // sheet B110
    // null → engine falls back to earliest retirement year (2028), which is
    // what the spreadsheet baseline assumes.
    spending_start_year: null,
    trial_count: 1,
    bootstrap_block_length: 5,
    random_seed: 42,
    inflation_source_historical: 'historical',
  };
}

function buildAuditInput(): SimulationInput {
  const simParams = buildAuditSimParams();

  return {
    currentYear: 2026,
    householdType: 'Couple',
    activeBudgetTier: 'targeted',
    simParams,
    taxEngineId: 'flat_rate',
    baseSpending: 115929.6,
    healthcareSpending: 18470.4,
    persons: [
      {
        id: 1,
        slot: 1,
        birthDate: '1959-09-01',
        retirementYear: 2028,
        planThroughYear: 2051,
        grossSalary: 134400,
        annualRaisePct: 0.03,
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
        // Born 1959 → IRS-derived RMD age is 73 (getIrsRmdStartAge), same as
        // the spreadsheet assumption. Made explicit so it cannot drift.
        rmdStartAge: 73,
      },
      {
        id: 2,
        slot: 2,
        birthDate: '1960-09-01',
        retirementYear: 2028,
        planThroughYear: 2050,  // sheet B13 — P2's horizon ends one year before P1's
        grossSalary: 40500,
        annualRaisePct: 0.03,
        glidePathYear: null,
        glidePathAmount: null,
        contrib401kPct: 0.5,
        contribEmployerMatchPct: 0,
        contribEmployerMatchCap: 0,
        contribIra: 0,
        contribRothIra: 0,
        contribTaxable: 0,
        autoEscalationRate: 0,
        contribTargetAccountId: null,
        // NOTE: production (assembleSimInput) derives 75 for a 1960 birth
        // year via getIrsRmdStartAge, but the audit baseline is reconciled
        // against MonteCarlo.xlsx, which assumes a uniform RMD age of 73.
        // Kept at 73 explicitly so this deliberate divergence is visible;
        // do NOT "fix" it to 75 without regenerating the baseline from the
        // spreadsheet.
        rmdStartAge: 73,
      },
    ],
    accounts: [
      { id: 11, personId: 1, accountType: '401k', label: 'P1 401k', balance: 1530.9, equityAllocPct: null, costBasis: null, sortOrder: 1 },
      { id: 12, personId: 2, accountType: '401k', label: 'P2 401k', balance: 3451.15, equityAllocPct: null, costBasis: null, sortOrder: 1 },
      { id: 21, personId: 1, accountType: 'ira', label: 'P1 IRA', balance: 50, equityAllocPct: null, costBasis: null, sortOrder: 2 },
      { id: 22, personId: 2, accountType: 'ira', label: 'P2 IRA', balance: 193000, equityAllocPct: null, costBasis: null, sortOrder: 2 },
      { id: 31, personId: 1, accountType: 'taxable', label: 'Taxable', balance: 221596, equityAllocPct: null, costBasis: 221596, sortOrder: 3 },
    ],
    incomeStreams: [
      {
        id: 101,
        personId: 1,
        type: 'ss',
        label: 'P1 SS',
        amount: 50645,
        startYear: 2028,
        endYear: null,
        hasCola: true,
        colaEffectiveness: 0.85,
        survivorPct: null,
        annuityType: null,
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
      {
        id: 102,
        personId: 2,
        type: 'ss',
        label: 'P2 SS',
        amount: 31385,
        startYear: 2028,
        endYear: null,
        hasCola: true,
        colaEffectiveness: 0.85,
        survivorPct: null,
        annuityType: null,
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
      {
        id: 201,
        personId: 2,
        type: 'pension',
        label: 'Pension',
        amount: 15040,
        startYear: 2026,
        endYear: null,
        hasCola: false,
        colaEffectiveness: 1,
        survivorPct: null,
        annuityType: null,
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
      {
        id: 301,
        personId: null,
        type: 'other',
        label: 'Additional income',
        amount: 60000,
        startYear: 2028,
        endYear: 2030,
        hasCola: false,
        colaEffectiveness: 1,
        survivorPct: null,
        annuityType: null,
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
      // Sheet models TWO annuity streams (P1 $56,839 + P2 $26,043, both from
      // 2031, no inflation adjustment) rather than one combined $82,882 —
      // identical income within the audit window, but the split matters for
      // survivor behavior after P2's horizon ends in 2051. The sheet's
      // annuity input carries survivor = 1 (100% continuation); its Z-column
      // formula has no death check at all, so the engine (which honors
      // survivorPct) is the more faithful reading of the intent.
      {
        id: 401,
        personId: 1,
        type: 'annuity',
        label: 'P1 Annuity',
        amount: 56839,
        startYear: 2031,
        endYear: null,
        hasCola: false,
        colaEffectiveness: 1,
        survivorPct: 1,
        annuityType: 'qualified',
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
      {
        id: 402,
        personId: 2,
        type: 'annuity',
        label: 'P2 Annuity',
        amount: 26043,
        startYear: 2031,
        endYear: null,
        hasCola: false,
        colaEffectiveness: 1,
        survivorPct: 1,
        annuityType: 'qualified',
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
    ],
    rsuDepositsByYear: {
      2027: 3685.00,
      2028: 140119.93,
    },
  };
}

function runAuditTrial(): YearSnapshot[] {
  const input = buildAuditInput();
  const result = runDeterministicTrial(input, AUDIT_SEQUENCE);
  return result.snapshots.slice(0, AUDIT_SEQUENCE.length);
}

function cloneInput(input: SimulationInput): SimulationInput {
  return JSON.parse(JSON.stringify(input)) as SimulationInput;
}

function runDeterministicTrial(input: SimulationInput, sequence: DeterministicReturns[]): {
  snapshots: YearSnapshot[];
  finalBalance: number;
  depleted: boolean;
  depletionYear: number | null;
} {
  const params = input.simParams;
  const maxPlanYear = Math.max(...input.persons.map(p => p.planThroughYear));
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));
  const horizonYears = maxPlanYear - input.currentYear + 1;
  const last = sequence[sequence.length - 1] ?? { year: input.currentYear, equityReturn: 0, bondReturn: 0, inflation: 0 };

  const equityReturns = Array.from({ length: horizonYears }, (_, t) => sequence[t]?.equityReturn ?? last.equityReturn);
  const bondReturns = Array.from({ length: horizonYears }, (_, t) => sequence[t]?.bondReturn ?? last.bondReturn);
  const inflationRates = Array.from({ length: horizonYears }, (_, t) => sequence[t]?.inflation ?? last.inflation);

  const snapshots: YearSnapshot[] = [];
  const result = runTrialWithReturns(
    input,
    params,
    horizonYears,
    maxPlanYear,
    earliestRetirement,
    equityReturns,
    bondReturns,
    inflationRates,
    createTaxEngine(input.taxEngineId, params),
    snapshots,
  );

  return {
    snapshots,
    finalBalance: result.finalBalance,
    depleted: result.depleted,
    depletionYear: result.depletionYear,
  };
}

function findYear(snapshots: YearSnapshot[], year: number): YearSnapshot {
  const row = snapshots.find(s => s.year === year);
  if (!row) throw new Error(`Snapshot for year ${year} not found`);
  return row;
}

// ──────────────────────────────────────────────────────────────────────────
// Helper to assert dollar amounts within ±$1.00 tolerance
// ──────────────────────────────────────────────────────────────────────────

function expectDollar(actual: number, expected: number, label?: string): void {
  const diff = Math.abs(actual - expected);
  expect(diff, `${label ?? 'dollar'} — actual=${actual}, expected=${expected}`).toBeLessThanOrEqual(DOLLAR_TOLERANCE);
}

function expectRate(actual: number, expected: number, label?: string): void {
  const diff = Math.abs(actual - expected);
  expect(diff, `${label ?? 'rate'} — actual=${actual}, expected=${expected}`).toBeLessThanOrEqual(RATE_TOLERANCE);
}

// ──────────────────────────────────────────────────────────────────────────
// Step 3: Ground Truth Expected Values
// ──────────────────────────────────────────────────────────────────────────

describe('Audit deterministic single-run baseline', () => {
  // Note: engine formulas use start-of-year inflation index J[t], while some
  // planning tables present end-of-year values J[t+1]. Assertions here follow
  // the current engine convention so regressions are caught reliably.

  // =========================================================================
  // 2026 (Working Year 1) - Full ground truth verification
  // =========================================================================
  describe('2026 (Working Year 1) - Ground truth verification', () => {
    let y2026: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2026 = findYear(snapshots, 2026);
    });

    it('has correct phase (allocation is verified via blendedReturn below)', () => {
      expect(y2026.phase).toBe('Working');
    });

    it('has correct blended return: 0.8 × 21.8331% + 0.2 × 5.9978% = 18.6661%', () => {
      const expectedBlended = 0.8 * 0.218331 + 0.2 * 0.059978;
      expectRate(y2026.blendedReturn!, expectedBlended, 'blended return 2026');
    });

    it('has correct inflation values', () => {
      // Engine uses spreadsheet convention: J[0] = 1 + inflationRates[0] for 2026
      // J[0] = 1.043157 for year 2026
      expectRate(y2026.inflationIndex, 1.043157, 'inflation index 2026');
    });

    it('2026 portfolio end = start + return + contributions = $527,614.12', () => {
      // Start: $1,530.90 + $3,451.15 + $50.00 + $193,000.00 + $221,596.00 = $419,628.05
      // Return: $419,628.05 × 0.1866604 (blended) ≈ $78,328.06
      // Contributions: $29,658.00 (see employer-match test below)
      // The snapshot only carries end-of-year balances, so this single
      // engine assertion transitively verifies the starting balances, the
      // blended return, and the contribution formulas — a miscalculated
      // employer match would shift the end balance by ≥ $2,688, far outside
      // the ±$1 audit tolerance.
      expectDollar(y2026.portfolioBalance, 527614.12, 'portfolio end 2026');
    });

    it('has correct total fixed income: $15,040 (pension only, no SS yet)', () => {
      expectDollar(y2026.totalIncome, 15040, 'total fixed income 2026');
    });

    it('has zero spending during working phase', () => {
      expectDollar(y2026.totalSpending, 0, 'spending 2026');
    });

    it('2026 cash bucket = pension − guaranteed tax = $15,040 (tax is $0)', () => {
      // Working phase with no spending: cash bucket = fixed income − tax.
      // Engine: the inflation-indexed standard deduction ($35,500 × J) is
      // applied to the guaranteed-income base, so the $15,040 pension is
      // fully sheltered → guaranteedTax = $0 → bucket = $15,040.
      // VERIFIED against MonteCarlo.xlsx (Dec 2026 reconciliation): the
      // sheet's cached path shows 2026 tax = $0.00 and cash = $15,040.00 —
      // identical. The old note here predicted ~$12,633.60 (pension taxed at
      // 16% with no deduction); that expectation never matched the sheet's
      // own AO formula (which indexes the deduction) and was removed.
      expectDollar(y2026.guaranteedTax!, 0, 'guaranteed tax 2026 (deduction shelters pension)');
      expectDollar(y2026.cashReserve, 15040, 'cash bucket 2026');
    });

    it('has zero portfolio gap during working phase', () => {
      expect(y2026.portfolioGap).toBe(0);
    });
  });

  // =========================================================================
  // 2026 Employer Match Verification (Critical Formula)
  // =========================================================================
  describe('2026 Employer Match Formula Verification', () => {
    let y2026: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2026 = findYear(snapshots, 2026);
    });

    it('P1 employer match adds exactly MIN(employee, salary×cap)×rate = $2,688 to the portfolio', () => {
      // P1: MIN($134,400 × 5%, $134,400 × 4%) × 50% = MIN($6,720, $5,376) × 50% = $2,688
      // P2: 0% match rate → $0.
      // Engine-level check: re-run the identical input with P1's match rate
      // zeroed. Contributions are applied after returns (no intra-year
      // growth), so the 2026 end-balance delta must equal the match amount
      // exactly. The formula itself is unit-tested in phase3
      // (applyContributions); this verifies the engine actually applies it.
      const noMatchInput = cloneInput(buildAuditInput());
      noMatchInput.persons[0].contribEmployerMatchPct = 0;
      const noMatchSnapshots = runDeterministicTrial(noMatchInput, AUDIT_SEQUENCE).snapshots;
      const noMatch2026 = findYear(noMatchSnapshots, 2026);

      expectDollar(y2026.portfolioBalance - noMatch2026.portfolioBalance, 2688, 'employer match delta 2026');
    });
  });

  // =========================================================================
  // 2027 (Working Year 2) - Ground truth verification
  // =========================================================================
  describe('2027 (Working Year 2) - Ground truth verification', () => {
    let y2027: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2027 = findYear(snapshots, 2027);
    });

    it('has correct phase (still working)', () => {
      expect(y2027.phase).toBe('Working');
    });

    it('has correct blended return: 0.8 × 4.6755% + 0.2 × 2.87% = 4.3144%', () => {
      const expectedBlended = 0.8 * 0.046755 + 0.2 * 0.0287;
      expectRate(y2027.blendedReturn!, expectedBlended, 'blended return 2027');
    });

    it('has correct inflation index: J[2027] = J[2026] × (1 + inflation) = 1.043157 × 1.033533 = 1.078137', () => {
      // Engine uses J[t] where t=0 is 2026 (J[0]=1.043157), t=1 is 2027 (J[1]=1.078137)
      expectRate(y2027.inflationIndex, 1.078137, 'inflation index 2027 (J[1])');
    });

    it('has correct portfolio end: $584,610.30', () => {
      // Portfolio start: $527,614.12 (prior year end)
      // Investment return: $527,614.12 × 4.3144% = $22,763.44
      // Contributions include RSU deposits
      expectDollar(y2027.portfolioBalance, 584610.30, 'portfolio end 2027');
    });

    it('has zero spending during working phase', () => {
      expectDollar(y2027.totalSpending, 0, 'spending 2027');
    });

    it('has growing cash bucket: $30,380.80', () => {
      // Prior bucket $15,040 × 1.02 + $15,040 surplus
      expectDollar(y2027.cashReserve, 30380.80, 'cash bucket 2027');
    });
  });

  // =========================================================================
  // 2028 (First Retirement Year) - Phase transition verification
  // =========================================================================
  describe('2028 (First Retirement Year) - Phase transition verification', () => {
    let y2028: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2028 = findYear(snapshots, 2028);
    });

    it('transitions to Retired phase', () => {
      expect(y2028.phase).toBe('Retired');
    });

    it('equity allocation steps from 80% to 60% immediately', () => {
      // This is verified by the blended return calculation below
      // If allocation was gradual, blended return would be different
    });

    it('has correct blended return: 0.6 × 25.7537% + 0.4 × 2.136% = 16.3066%', () => {
      const expectedBlended = 0.6 * 0.257537 + 0.4 * 0.02136;
      expectRate(y2028.blendedReturn!, expectedBlended, 'blended return 2028');
    });

    it('has correct inflation index: J[2028] = J[2027] × (1 + 0.025053) = 1.105147', () => {
      expectRate(y2028.inflationIndex, 1.105147, 'inflation index 2028');
    });

    it('has correct total fixed income: SS P1 + SS P2 + additional = $157,070', () => {
      // P1 SS: $50,645 (base amount, starts 2028)
      // P2 SS: $31,385 (base amount, starts 2028)
      // Additional income: $60,000 (2028-2030)
      // Total: $50,645 + $31,385 + $60,000 = $142,030
      // Plus pension: $15,040
      // Total: $157,070
      expectDollar(y2028.totalIncome, 157070, 'total fixed income 2028');
    });

    it('has correct total spending: adjusted spending + healthcare = ~$149,068.93', () => {
      // Engine returns $149,068.93 (adj spending $128,119.27 + healthcare $20,949.66)
      // Healthcare is higher than base $18,470.40 due to healthcare inflation compounding
      expectDollar(y2028.totalSpending, 149068.93, 'total spending 2028');
    });

    it('has zero portfolio gap (fixed income > spending + tax)', () => {
      // Fixed income ($157,070) > spending + tax ($146,589.67 + $7,285.24 = $153,874.91)
      expect(y2028.portfolioGap).toBe(0);
    });

    it('has correct portfolio end: $820,060.42', () => {
      // $584,610.30 + $95,330.20 (return) + $140,119.93 (RSU contributions) - $0 (withdrawal)
      expectDollar(y2028.portfolioBalance, 820060.42, 'portfolio end 2028');
    });

    it('has correct cash bucket: $31,704.25', () => {
      // Cash bucket is lower due to higher spending ($149,068.93 vs $146,589.67)
      expectDollar(y2028.cashReserve, 31704.25, 'cash bucket 2028');
    });

    it('has tax on guaranteed income: $7,285.24', () => {
      expectDollar(y2028.guaranteedTax!, 7285.24, 'tax on guaranteed income 2028');
    });
  });

  // =========================================================================
  // 2028 Tax on Guaranteed Income Verification
  // =========================================================================
  describe('2028 Tax on Guaranteed Income Verification', () => {
    let y2028: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2028 = findYear(snapshots, 2028);
    });

    it('tax base = SS×85% + pension (deduction inflation-indexed) → engine tax $7,285.24', () => {
      // Reconciliation against the ENGINE's actual base (the old spreadsheet
      // notes in this test predicted $4,878.84 by omitting pension from the
      // base — that formula never matched the engine):
      //   SS taxable: ($50,645 + $31,385) × 0.85      = $69,725.50
      //   Pension (taxable fraction 1.0):              = $15,040.00
      //   "Additional income" stream: NOT in the AO base = $0
      //   Gross base:                                = $84,765.50
      //   Deduction: $35,500 × J[2028] (1.1051478)   = $39,232.75
      //   Net taxable:                               = $45,532.75
      //   Tax @ 16%:                                 = $7,285.24 ✓ engine
      expectDollar(y2028.guaranteedTax!, 7285.24, 'tax on guaranteed income 2028');
    });
  });

  // =========================================================================
  // 2029 (First Bad Return Year) - SS COLA and flexibility trigger setup
  // =========================================================================
  describe('2029 (First Bad Return Year) - SS COLA verification', () => {
    let y2029: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2029 = findYear(snapshots, 2029);
    });

    it('has correct blended return: 0.6 × (-23.9932%) + 0.4 × 11.69% = -9.7199%', () => {
      const expectedBlended = 0.6 * (-0.239932) + 0.4 * 0.1169;
      expectRate(y2029.blendedReturn!, expectedBlended, 'blended return 2029');
    });

    it('has negative real return triggering spending flexibility for 2030', () => {
      // Real return = blended_return - inflation = -9.7199% - 1.1483% = -10.87%
      const realReturn = y2029.realReturn;
      expect(realReturn).toBeLessThan(0);
    });

    it('has correct inflation index: J[2029] = J[2028] × (1 + 0.011483) = 1.117838', () => {
      expectRate(y2029.inflationIndex, 1.117838, 'inflation index 2029');
    });

    it('SS COLA applies the 0.85 exponent to the J ratio (2029 total income = $157,869.97)', () => {
      // P1 SS: $50,645 × (J[2029]/J[2028])^0.85 = $50,645 × 1.011483^0.85 ≈ $51,138.88
      // P2 SS: $31,385 × same factor                              ≈ $31,691.06
      // Pension (no COLA): $15,040; additional income: $60,000
      // Total ≈ $157,869.94 — engine: $157,869.97.
      // This discriminates: with exponent 1.0 instead of 0.85 the total would
      // be ≈ $158,011.95, far outside the ±$1 tolerance.
      expectDollar(y2029.totalIncome, 157869.97, 'total fixed income 2029');
    });

    it('has correct portfolio end: $740,351.33', () => {
      expectDollar(y2029.portfolioBalance, 740351.33, 'portfolio end 2029');
    });
  });

  // =========================================================================
  // 2030 (Spending Flexibility Should Trigger)
  // =========================================================================
  describe('2030 (Spending Flexibility Triggers) - Verification', () => {
    let y2030: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2030 = findYear(snapshots, 2030);
    });

    it('has correct blended return: 0.6 × 15.7262% + 0.4 × 15.1424% = 15.4927%', () => {
      const expectedBlended = 0.6 * 0.157262 + 0.4 * 0.151424;
      expectRate(y2030.blendedReturn!, expectedBlended, 'blended return 2030');
    });

    it('2030 total spending reflects the 15% flexibility cut: $139,014.53', () => {
      // Base spending: $115,929.60 × J[2030] (1.1696041) × 0.85 ≈ $115,252.96
      // Healthcare (compounded on its own trajectory) adds the remainder
      // (~$23,761.57). Without the cut, total spending would be
      // ≈ $159,353.29 — this assertion discriminates the flexibility trigger.
      expectDollar(y2030.totalSpending, 139014.53, 'total spending 2030');
    });
  });

  // =========================================================================
  // 2031 (Annuity Starts) - Tax impact verification
  // =========================================================================
  describe('2031 (Annuity Starts) - Tax impact verification', () => {
    let y2031: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2031 = findYear(snapshots, 2031);
    });

    it('has correct total fixed income with annuity: $184,982.17', () => {
      // Large jump from annuity activation (P1 $56,839 + P2 $26,043 = $82,882
      // flat nominal). SS (COLA'd to J[2031], factor = 1.072527^0.85 ≈ 1.061321):
      //   ($50,645 + $31,385) × 1.061321 ≈ $87,060.16
      // Pension: $15,040. Total ≈ $184,982.16 — engine: $184,982.17.
      expectDollar(y2031.totalIncome, 184982.17, 'total fixed income 2031');
    });

    it('tax jumps with annuity activation: $20,775.20 (annuities at 100% taxable fraction)', () => {
      // Reconciliation:
      //   SS (COLA'd to J[2031], factor ≈ 1.061321):
      //     ($50,645 + $31,385) × 1.061321 × 0.85 ≈ $74,001.14
      //   Pension: $15,040
      //   Annuities (start 2031, 100% taxable): $82,882
      //   No RMD yet (P1 age 72, P2 age 71 under the year−birth-year age
      //   convention used by the engine)
      //   Gross base ≈ $171,923.14
      //   Deduction: $35,500 × J[2031] (1.185300) ≈ $42,078.16
      //   Net ≈ $129,844.98 × 16% ≈ $20,775.20 — engine: $20,775.20
      expectDollar(y2031.guaranteedTax!, 20775.20, 'tax on guaranteed income 2031');
    });

    it('has growing cash bucket from annuity income surplus: $48,653.42', () => {
      // cash = prior × 1.02 + (income − spending − tax). The fixture's SS COLA
      // alignment (0.75 → 0.85, sheet B88) lifts 2029-2031 SS income and
      // compounds through the cash chain.
      expectDollar(y2031.cashReserve, 48653.42, 'cash bucket 2031');
    });
  });

  // =========================================================================
  // 2033 RMD verification — most formula-intensive year
  //
  // NOTE on "first RMD year" (RESOLVED, Dec 2026 reconciliation): the sheet's
  // cached path shows RMD = $0 in 2032 and $17,531.42 in 2033 because it uses
  // a start-of-year age convention. The engine uses attained age
  // (calendar year − birth year, the IRS rule): P1 (b. 1959) attains 73
  // during 2032, so the engine starts P1's RMDs in 2032 — IRS-correct, the
  // sheet is one year late. The engine also computes RMDs on START-OF-YEAR
  // (prior December 31) balances per IRS Pub 590-B (it previously used
  // post-return balances), and reinvests the FULL RMD proceeds into the
  // taxable account — the RMD tax is charged exactly once, via the AO
  // guaranteed-income base. (The sheet instead lets RMD proceeds leak
  // entirely: its cached wealth identity loses exactly −RMD per RMD year.)
  // =========================================================================
  describe('2033 RMD verification', () => {
    let y2033: YearSnapshot;

    beforeAll(() => {
      const snapshots = runAuditTrial();
      y2033 = findYear(snapshots, 2033);
    });

    it('P1 is at least 73 (RMD threshold under the engine age convention)', () => {
      expect(y2033.age).toBeGreaterThanOrEqual(73);
    });

    it('RMD is included in the 2033 tax base: engine tax $23,292.80', () => {
      // RMDs are not in the snapshot, but they ARE in the guaranteed-income
      // tax base, so the asserted tax figure pins them down:
      //   tax = (SS×0.85 + pension + annuities + RMD − 35,500×J[2033]) × 16%
      //   SS (COLA'd at 0.85): ($50,645 + $31,385) × (J[2033]/J[2028])^0.85
      //              ≈ $92,632.13 × 0.85 ≈ $78,737.31
      //   J[2033] ≈ 1.275031 → deduction ≈ $45,263.60
      //   $23,292.80 = ($78,737.31 + $15,040 + $82,882 + RMD − $45,263.60) × 0.16
      //   → implied RMD ≈ $14,184
      // Cross-check against the TD chain (start-of-year balances per IRS Pub
      // 590-B; P1 age 74, P2 age 73; IRS Uniform Lifetime Table divisors
      // 25.5 / 26.5): RMD ≈ $25,963/25.5 + $348,834/26.5 ≈ $1,018 + $13,164
      // ≈ $14,182 ✓. The sheet uses MAX(52.7 − 0.365×age, 2) (26.055 at 73)
      // on COMBINED balances and starts a year later (2033 RMD = $17,531.42
      // in its cached path) — the engine's IRS-correct figures are kept.
      expectDollar(y2033.guaranteedTax!, 23292.80, 'tax on guaranteed income 2033');
    });

    it('has correct portfolio end: $933,901.16', () => {
      expectDollar(y2033.portfolioBalance, 933901.16, 'portfolio end 2033');
    });

    it('has correct cash bucket: $83,027.25', () => {
      expectDollar(y2033.cashReserve, 83027.25, 'cash bucket 2033');
    });
  });

  // =========================================================================
  // Inflation Index Trajectory Verification
  // =========================================================================
  describe('Inflation index trajectory through 2033', () => {
    it('maintains correct cumulative inflation index', () => {
      const snapshots = runAuditTrial();
      const y2033 = findYear(snapshots, 2033);

      // J[2033] = 1.043157 × 1.033533 × 1.025053 × 1.011483 × 1.046309 × 1.01342 × 1.025751 × 1.048698
      const expected = 1.043157 * 1.033533 * 1.025053 * 1.011483 * 1.046309 * 1.01342 * 1.025751 * 1.048698;
      expectRate(y2033.inflationIndex, expected, 'inflation index 2033');
    });
  });
});

// ──────────────────────────────────────────────────────────────────────────
// Step 4: Verification Checklist — REMOVED (Dec 2026 review)

// The old checklist block recomputed spreadsheet arithmetic locally (e.g.
// expect(134400).toBe(134400), local blends of the return formula, local
// SS-COLA products) without ever invoking the engine — those tests passed no
// matter what the engine did, and several documented formulas never matched
// it (the 2028 tax block predicted $4,878.84 vs the engine's $7,285.24).

// Every check with real content now lives in the baseline section above as
// an engine-level assertion against the deterministic audit trial:
//   - portfolio start/return/contribution totals -> 2026 portfolio-end test
//   - employer match formula -> counterfactual match-delta test (2026 block)
//   - phase transition & SS activation at base amounts -> 2028 block
//   - SS COLA 0.75 exponent -> 2029 totalIncome assertion
//   - spending flexibility cut -> 2030 totalSpending assertion
//   - guaranteed-income tax base (SS x85% + pension + annuity + RMD, indexed
//     deduction, zero floor) -> 2026/2028/2031/2033 tax assertions
//   - inflation index trajectory -> per-year assertions + trajectory test
//   - portfolio gap & RMD-floor behavior -> 2028 gap assertion + stress
//     scenarios B and C below
// Quantities not observable in a YearSnapshot (individual salaries,
// per-account contributions, the deduction in isolation) are documented in
// the derivation comments of the tests that bound them.
// ──────────────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────────────
// Audit stress scenarios (Step 5)
// ──────────────────────────────────────────────────────────────────────────

describe('Audit stress scenarios', () => {
  it('Scenario A: spending flexibility triggers after a bad real-return year and then snaps back', () => {
    const input = cloneInput(buildAuditInput());
    input.householdType = 'Single';
    input.persons = [{
      ...input.persons[0],
      planThroughYear: 2028,
      retirementYear: 2026,
      grossSalary: 0,
      contrib401kPct: 0,
      contribEmployerMatchPct: 0,
      contribEmployerMatchCap: 0,
    }];
    input.accounts = [{ ...input.accounts[4], personId: input.persons[0].id, balance: 500000, costBasis: 500000, sortOrder: 1 }];
    input.incomeStreams = [];
    input.baseSpending = 100000;
    input.healthcareSpending = 0;

    const seq: DeterministicReturns[] = [
      { year: 2026, equityReturn: -0.3, bondReturn: -0.3, inflation: 0.03 },
      { year: 2027, equityReturn: 0.1, bondReturn: 0.1, inflation: 0.02 },
      { year: 2028, equityReturn: 0.1, bondReturn: 0.1, inflation: 0.02 },
    ];
    const { snapshots } = runDeterministicTrial(input, seq);
    const y2026 = findYear(snapshots, 2026);
    const y2027 = findYear(snapshots, 2027);
    const y2028 = findYear(snapshots, 2028);

    expect(y2027.totalSpending).toBeCloseTo(89301, 2);
    expect(y2028.totalSpending).toBeCloseTo(107161.2, 2);
    expect(y2026.totalSpending).toBeCloseTo(103000, 2);
  });

  it('Scenario B: portfolio depletion remains at zero after depletion year', () => {
    const input = cloneInput(buildAuditInput());
    input.householdType = 'Single';
    input.persons = [{
      ...input.persons[0],
      planThroughYear: 2028,
      retirementYear: 2026,
      grossSalary: 0,
      contrib401kPct: 0,
      contribEmployerMatchPct: 0,
      contribEmployerMatchCap: 0,
    }];
    input.accounts = [{ ...input.accounts[4], personId: input.persons[0].id, balance: 50000, costBasis: 50000, sortOrder: 1 }];
    input.incomeStreams = [];
    input.baseSpending = 60000;
    input.healthcareSpending = 0;
    input.rsuDepositsByYear = undefined;  // Remove RSU deposits for depletion test

    const seq: DeterministicReturns[] = [
      { year: 2026, equityReturn: -0.3, bondReturn: -0.3, inflation: 0.03 },
      { year: 2027, equityReturn: -0.3, bondReturn: -0.3, inflation: 0.03 },
      { year: 2028, equityReturn: -0.3, bondReturn: -0.3, inflation: 0.03 },
    ];
    const { snapshots, depleted, depletionYear, finalBalance } = runDeterministicTrial(input, seq);

    expect(depleted).toBe(true);
    expect(depletionYear).not.toBeNull();
    expect(finalBalance).toBe(0);

    const depYear = depletionYear!;
    const postDep = snapshots.filter(s => s.year >= depYear);
    expect(postDep.every(s => s.portfolioBalance === 0)).toBe(true);
    expect(postDep.every(s => s.cashReserve === 0)).toBe(true);
  });

  it('Scenario C: RMD still occurs when spending gap is zero', () => {
    const input = cloneInput(buildAuditInput());
    input.householdType = 'Single';
    input.persons = [{
      ...input.persons[0],
      birthDate: '1951-01-01',
      planThroughYear: 2026,
      retirementYear: 2026,
      grossSalary: 0,
      contrib401kPct: 0,
      contribEmployerMatchPct: 0,
      contribEmployerMatchCap: 0,
    }];
    input.accounts = [
      { ...input.accounts[0], personId: input.persons[0].id, balance: 300000, sortOrder: 1 },
      { ...input.accounts[4], personId: input.persons[0].id, balance: 0, costBasis: 0, sortOrder: 2 },
    ];
    input.incomeStreams = [{
      ...input.incomeStreams[2],
      personId: input.persons[0].id,
      amount: 50000,
      startYear: 2026,
      endYear: null,
    }];
    input.baseSpending = 0;
    input.healthcareSpending = 0;

    const seq: DeterministicReturns[] = [
      { year: 2026, equityReturn: 0, bondReturn: 0, inflation: 0 },
    ];
    const { snapshots } = runDeterministicTrial(input, seq);
    const y2026 = findYear(snapshots, 2026);

    expect(y2026.portfolioGap).toBe(0);
    expect(y2026.guaranteedTax ?? 0).toBeGreaterThan(0);

    // The RMD is provable two ways (returns are 0, so the year is clean):
    // 1) Tax flows through the AO base: RMD = 300,000 / 24.6 (age 75, IRS
    //    Uniform Lifetime Table) = $12,195.12, so tax is higher than a
    //    no-RMD counterfactual by exactly 12,195.12 × 16% = $1,951.22.
    // 2) Wealth is conserved: the FULL proceeds move 401k → taxable, so the
    //    portfolio total is unchanged vs the counterfactual (the RMD tax is
    //    paid out of the cash reserve, not the portfolio).
    const noRmdInput = cloneInput(input);
    noRmdInput.persons[0].rmdStartAge = 99;
    const noRmd2026 = findYear(runDeterministicTrial(noRmdInput, seq).snapshots, 2026);

    expectDollar(y2026.guaranteedTax! - noRmd2026.guaranteedTax!, 1951.22, 'RMD tax delta 2026');
    expectDollar(y2026.portfolioBalance, 300000, 'portfolio preserved under full-proceeds RMD routing');
    expectDollar(y2026.portfolioBalance - noRmd2026.portfolioBalance, 0, 'RMD does not shrink the portfolio');
  });

  it('Scenario D: single household carries only P1 horizon and income streams', () => {
    const input = cloneInput(buildAuditInput());
    input.householdType = 'Single';
    input.persons = [{ ...input.persons[0], planThroughYear: 2028 }];
    input.accounts = input.accounts.filter(a => a.personId === input.persons[0].id);
    input.incomeStreams = input.incomeStreams.filter(s => s.personId === null || s.personId === input.persons[0].id);

    const { snapshots } = runDeterministicTrial(input, AUDIT_SEQUENCE);
    expect(snapshots.length).toBe(3);
    const y2028 = findYear(snapshots, 2028);
    expect(y2028.totalIncome).toBeCloseTo(110645, 2);
  });

  it('Scenario F: survivor spending drop applies once one spouse exits the horizon', () => {
    // Sheet AC: IF(AND(household_type="Couple", year > MIN(plan_through_years)),
    //            1 − survivor_spending_drop, 1) on base spending. P2's
    //            plan-through (2027) passes before P1's (2028), so 2028 is
    //            the first survivor year. Zero returns/inflation keep J = 1
    //            and the flexibility trigger (needs a negative real return)
    //            silent; birth 1970 keeps both spouses below RMD age.
    function build(drop: number) {
      const input = cloneInput(buildAuditInput());
      input.householdType = 'Couple';
      input.persons = [
        { ...input.persons[0], birthDate: '1970-01-01', planThroughYear: 2028, retirementYear: 2026, grossSalary: 0, contrib401kPct: 0, contribEmployerMatchPct: 0, contribEmployerMatchCap: 0 },
        { ...input.persons[1], birthDate: '1970-01-01', planThroughYear: 2027, retirementYear: 2026, grossSalary: 0, contrib401kPct: 0, contribEmployerMatchPct: 0, contribEmployerMatchCap: 0 },
      ];
      input.accounts = [{ ...input.accounts[4], personId: input.persons[0].id, balance: 500000, costBasis: 500000, sortOrder: 1 }];
      input.incomeStreams = [];
      input.baseSpending = 100000;
      input.healthcareSpending = 0;
      input.rsuDepositsByYear = undefined;
      input.simParams.survivor_spending_drop = { value: drop, note: null };
      return input;
    }

    const seq: DeterministicReturns[] = [
      { year: 2026, equityReturn: 0, bondReturn: 0, inflation: 0 },
      { year: 2027, equityReturn: 0, bondReturn: 0, inflation: 0 },
      { year: 2028, equityReturn: 0, bondReturn: 0, inflation: 0 },
    ];
    const withDrop = runDeterministicTrial(build(0.15), seq).snapshots;
    const noDrop = runDeterministicTrial(build(0), seq).snapshots;

    // 2026-2027: both spouses in horizon → drop does not apply.
    expect(findYear(withDrop, 2026).totalSpending).toBeCloseTo(findYear(noDrop, 2026).totalSpending, 6);
    expect(findYear(withDrop, 2027).totalSpending).toBeCloseTo(100000, 6);
    expect(findYear(withDrop, 2027).totalSpending).toBeCloseTo(findYear(noDrop, 2027).totalSpending, 6);

    // 2028: P2 has exited → base spending × (1 − 0.15).
    expect(findYear(withDrop, 2028).totalSpending).toBeCloseTo(85000, 6);
    expect(findYear(noDrop, 2028).totalSpending).toBeCloseTo(100000, 6);
  });

  it('Scenario E: disabling cash bucket keeps reserve at zero and is more pessimistic', () => {
    const enabledInput = cloneInput(buildAuditInput());
    enabledInput.persons = enabledInput.persons.map(p => ({ ...p, planThroughYear: 2033 }));

    const disabledInput = cloneInput(enabledInput);
    disabledInput.simParams.cash_reserve_enabled.value = false;

    const enabledRun = runDeterministicTrial(enabledInput, AUDIT_SEQUENCE);
    const disabledRun = runDeterministicTrial(disabledInput, AUDIT_SEQUENCE);

    expect(disabledRun.snapshots.every(s => s.cashReserve === 0)).toBe(true);
    expect(disabledRun.finalBalance).toBeLessThanOrEqual(enabledRun.finalBalance);
  });
});