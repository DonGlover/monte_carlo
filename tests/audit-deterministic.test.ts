import { describe, expect, it } from 'vitest';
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

function buildAuditSimParams(): SimParams {
  return {
    equity_mean: { value: 0.07, note: null },
    equity_stddev: { value: 0.15, note: null },
    bond_mean: { value: 0.035, note: null },
    bond_stddev: { value: 0.06, note: null },
    inflation_mean: { value: 0.035, note: null },
    inflation_stddev: { value: 0.015, note: null },
    healthcare_inflation_rate: { value: 0.065, note: null },
    healthcare_premium: { value: 18470.4, note: null },
    ss_cola_effectiveness: { value: 0.75, note: null },
    effective_income_tax_rate: { value: 0.16, note: null },
    spending_flexibility_pct: { value: 0.15, note: null },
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
    spending_phasedown_year: null,
    spending_phasedown_pct: 0,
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
      },
      {
        id: 2,
        slot: 2,
        birthDate: '1960-09-01',
        retirementYear: 2028,
        planThroughYear: 2051,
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
        colaEffectiveness: 0.75,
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
        colaEffectiveness: 0.75,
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
      {
        id: 401,
        personId: 1,
        type: 'annuity',
        label: 'Annuity',
        amount: 82882,
        startYear: 2031,
        endYear: null,
        hasCola: false,
        colaEffectiveness: 1,
        survivorPct: null,
        annuityType: 'qualified',
        annuityCostBasis: null,
        annuityExpectedReturn: null,
        annuityBasisRecovered: 0,
      },
    ],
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

describe('Audit deterministic single-run baseline', () => {
  // Note: engine formulas use start-of-year inflation index J[t], while some
  // planning tables present end-of-year values J[t+1]. Assertions here follow
  // the current engine convention so regressions are caught reliably.
  it('matches key working-year checks in 2026', () => {
    const snapshots = runAuditTrial();
    const y2026 = findYear(snapshots, 2026);

    expect(y2026.phase).toBe('Working');
    expect(y2026.totalSpending).toBeCloseTo(0, 2);
    expect(y2026.totalIncome).toBeCloseTo(15040, 2);
    expect(y2026.inflationIndex).toBeCloseTo(1, 6);
    expect(y2026.blendedReturn).toBeCloseTo(0.1866604, 6);
    expect(Math.abs(y2026.portfolioBalance - 527614.12)).toBeLessThanOrEqual(1);
    expect(y2026.cashReserve).toBeCloseTo(15040, 2);
  });

  it('keeps total spending at zero during second working year (2027)', () => {
    const snapshots = runAuditTrial();
    const y2027 = findYear(snapshots, 2027);

    expect(y2027.phase).toBe('Working');
    expect(y2027.totalSpending).toBeCloseTo(0, 2);
    expect(y2027.inflationIndex).toBeCloseTo(1.043157, 6);
    expect(y2027.blendedReturn).toBeCloseTo(0.043144, 6);
  });

  it('transitions to retirement behavior in 2028', () => {
    const snapshots = runAuditTrial();
    const y2028 = findYear(snapshots, 2028);

    expect(y2028.phase).toBe('Retired');
    expect(y2028.totalIncome).toBeCloseTo(157070, 2);
    expect(y2028.totalSpending).toBeCloseTo(145937.6, 2);
    expect(y2028.inflationIndex).toBeCloseTo(1.078137, 6);
    expect(y2028.blendedReturn).toBeCloseTo(0.1630662, 6);
  });

  it('applies spending flexibility cut in 2030 after negative real return in 2029', () => {
    const snapshots = runAuditTrial();
    const y2029 = findYear(snapshots, 2029);
    const y2030 = findYear(snapshots, 2030);

    expect(y2029.realReturn ?? 0).toBeLessThan(0);
    expect(y2030.totalSpending).toBeCloseTo(133913.5, 2);
  });

  it('activates annuity income in 2031 and RMD era dynamics by 2033', () => {
    const snapshots = runAuditTrial();
    const y2031 = findYear(snapshots, 2031);
    const y2033 = findYear(snapshots, 2033);

    expect(y2031.totalIncome).toBeGreaterThan(180000);
    expect(y2033.guaranteedTax ?? 0).toBeGreaterThan(0);
    expect(y2033.phase).toBe('Retired');
  });

  it('keeps deterministic inflation index trajectory stable through 2033', () => {
    const snapshots = runAuditTrial();
    const y2033 = findYear(snapshots, 2033);

    expect(y2033.inflationIndex).toBeCloseTo(1.2158228873237342, 6);
  });
});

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

    expect(y2027.totalSpending).toBeCloseTo(87550, 2);
    expect(y2028.totalSpending).toBeCloseTo(105060, 2);
    expect(y2026.totalSpending).toBeCloseTo(100000, 2);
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
    expect(y2026.portfolioBalance).toBeLessThan(300000);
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
