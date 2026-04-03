// Parametric Monte Carlo Engine
// Draws random annual returns from normal distributions, runs N trials

import type {
  SimulationInput, SimulationOutput, TrialOutput,
  AccountState, IncomeStreamState, SimulationProgress,
  YearSnapshot,
} from './types';
import { buildInflationIndex } from './inflation';
import { computeYearIncome } from './income';
import { computeYearSpending } from './spending';
import { executeWithdrawals, accountRmd } from './withdrawals';
import { applyContributions } from './contributions';
import { applyReturns, updateCashReserve, totalPortfolioBalance } from './portfolio';
import { createTaxEngine } from './tax-engine/factory';
import type { TaxEngine } from './tax-engine/interface';

// ── Random number utilities ─────────────────────────────────────────────

/** Seeded PRNG (xoshiro128**). Pass null seed for Math.random() fallback. */
export function createRng(seed: number | null): () => number {
  if (seed === null) return Math.random;
  // Simple splitmix32 to initialise state from a single seed
  let s = seed | 0;
  function splitmix32() {
    s |= 0; s = (s + 0x9e3779b9) | 0;
    let t = s ^ (s >>> 16); t = Math.imul(t, 0x21f0aaad);
    t ^= (t >>> 15); t = Math.imul(t, 0x735a2d97);
    t ^= (t >>> 15);
    return (t >>> 0) / 4294967296;
  }
  return splitmix32;
}

/** Box-Muller transform for standard normal draws */
export function normalDraw(rng: () => number, mean: number, stddev: number): number {
  let u1: number, u2: number;
  do { u1 = rng(); } while (u1 === 0);
  u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + stddev * z;
}

// ── Helper: derive age from birth date and year ─────────────────────────

export function ageInYear(birthDate: string, year: number): number {
  const birth = new Date(birthDate);
  return year - birth.getFullYear();
}

// ── Helper: initialise account state from input ─────────────────────────

export function initAccountStates(input: SimulationInput): AccountState[] {
  return input.accounts.map(a => ({
    id: a.id,
    personId: a.personId,
    accountType: a.accountType,
    balance: a.balance,
    costBasis: a.costBasis ?? a.balance,
    equityAllocPct: a.equityAllocPct,
    sortOrder: a.sortOrder,
  }));
}

export function initStreamStates(input: SimulationInput): IncomeStreamState[] {
  return input.incomeStreams.map(s => ({
    id: s.id,
    personId: s.personId,
    type: s.type,
    amount: s.amount,
    startYear: s.startYear,
    endYear: s.endYear,
    hasCola: s.hasCola,
    colaEffectiveness: s.colaEffectiveness,
    annuityType: s.annuityType,
    annuityCostBasis: s.annuityCostBasis,
    annuityExpectedReturn: s.annuityExpectedReturn,
    basisRecovered: s.annuityBasisRecovered,
  }));
}

// ── Core engine ─────────────────────────────────────────────────────────

export function runParametricSimulation(
  input: SimulationInput,
  onProgress?: (progress: SimulationProgress) => void,
): SimulationOutput {
  const params = input.simParams;
  const trialCount = params.trial_count;
  const rng = createRng(params.random_seed);
  const taxEngine: TaxEngine = createTaxEngine(input.taxEngineId, params);

  // Planning horizon
  const maxPlanYear = Math.max(
    ...input.persons.map(p => p.planThroughYear),
  );
  const horizonYears = maxPlanYear - input.currentYear + 1;

  // Check pre-retirement: any person still working?
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));

  const trials: TrialOutput[] = [];

  for (let trial = 0; trial < trialCount; trial++) {
    // Draw random series for this trial
    const inflationRates: number[] = [];
    const equityReturns: number[] = [];
    const bondReturns: number[] = [];
    for (let t = 0; t < horizonYears; t++) {
      inflationRates.push(normalDraw(rng, params.inflation_mean.value, params.inflation_stddev.value));
      equityReturns.push(normalDraw(rng, params.equity_mean.value, params.equity_stddev.value));
      bondReturns.push(normalDraw(rng, params.bond_mean.value, params.bond_stddev.value));
    }

    const result = runTrialWithReturns(
      input, params, horizonYears, maxPlanYear, earliestRetirement,
      equityReturns, bondReturns, inflationRates, taxEngine,
    );
    trials.push({ trialNum: trial, ...result });

    // Progress reporting every 50 trials
    if (onProgress && (trial + 1) % 50 === 0) {
      onProgress({ completedTrials: trial + 1, totalTrials: trialCount });
    }
  }

  // Final progress
  if (onProgress) {
    onProgress({ completedTrials: trialCount, totalTrials: trialCount });
  }

  return computeStats(trials);
}

/** Run a single trial with pre-built return arrays. Shared by parametric and historical engines. */
export function runTrialWithReturns(
  input: SimulationInput,
  params: typeof input.simParams,
  horizonYears: number,
  maxPlanYear: number,
  earliestRetirement: number,
  equityReturns: number[],
  bondReturns: number[],
  inflationRates: number[],
  taxEngine: TaxEngine,
  captureSnapshots?: YearSnapshot[],
): { finalBalance: number; depleted: boolean; depletionYear: number | null } {
  // Build inflation index: J[0]=1, J[1], ..., J[horizonYears]
  const J = buildInflationIndex(inflationRates);

  // Initialise mutable state
  let accounts = initAccountStates(input);
  let streams = initStreamStates(input);
  let cashReserve = params.starting_cash_reserve.value;
  let priorYearRealReturn: number | null = null;
  let depleted = false;
  let depletionYear: number | null = null;

  // Track alive status for each person by year
  const personDeathYears = new Map<number, number>();
  for (const p of input.persons) {
    personDeathYears.set(p.id, p.planThroughYear);
  }

  for (let t = 0; t < horizonYears; t++) {
    const year = input.currentYear + t;
    const preRetirement = year < earliestRetirement;

    // Determine alive persons this year
    const alivePersonIds = input.persons
      .filter(p => year <= p.planThroughYear)
      .map(p => p.id);

    // For survivor logic: if couple, and only one alive, get survivorId
    let survivorId: number | null = null;
    if (input.householdType === 'Couple' && alivePersonIds.length === 1) {
      survivorId = alivePersonIds[0];
    }

    // ── Step 1: Pre-retirement contributions ──
    if (preRetirement) {
      for (const person of input.persons) {
        accounts = applyContributions(person, accounts, year, input.currentYear);
      }
    }

    // ── Step 2: Investment returns ──
    const defaultEquityAlloc = preRetirement
      ? params.pre_retirement_equity_alloc
      : params.post_retirement_equity_alloc;

    const returnResult = applyReturns(
      accounts, equityReturns[t], bondReturns[t],
      defaultEquityAlloc, preRetirement, params.pre_retirement_equity_alloc,
    );
    accounts = returnResult.accounts;
    const blendedReturn = returnResult.blendedReturn;

    // Real return for spending flexibility trigger
    const realReturn = blendedReturn - inflationRates[t];

    // ── Step 3: Compute income with survivor SS logic ──
    const incomeResult = computeYearIncome(
      streams, year, input.currentYear, J,
      params.ss_cola_effectiveness.value,
      params.ss_taxable_fraction,
      params.pension_taxable_fraction,
      { alivePersonIds, survivorId }
    );
    streams = incomeResult.updatedStreams;

    // ── Step 4: Compute spending ──
    // Healthcare inflates from simulation start (t=0). The $18,470 value is in 2026 dollars,
    // so it will be higher by the time retirement starts in 2028.
    // HC is zeroed pre-retirement, but t keeps compounding so retirement-year amount is correct.
    const spendingResult = computeYearSpending(
      input.baseSpending,
      preRetirement ? 0 : input.healthcareSpending,
      J[t],
      params.healthcare_inflation_rate.value,
      t,  // years since simulation start (2026 budget dollars)
      params.spending_phasedown_year,
      params.spending_phasedown_pct,
      year,
      params.spending_flexibility_pct.value,
      priorYearRealReturn,
      maxPlanYear,
    );

    // ── Steps 5–8: tax, cash reserve, and withdrawals only apply post-retirement ──
    // Pre-retirement: portfolio is never drawn to cover living expenses.
    if (!preRetirement) {
    // Build person age map (shared by RMD pre-computation and withdrawal sequencing)
    const personAges = new Map<number, number>();
    for (const p of input.persons) {
      personAges.set(p.id, ageInYear(p.birthDate, year));
    }

    // Pre-compute total RMD — included in the guaranteed income tax base (AO)
    // matching the spreadsheet formula: tax on (SS + pension + annuity + RMD - stdDed)
    let totalRmd = 0;
    for (const acct of accounts) {
      if (acct.accountType === '401k' || acct.accountType === 'ira') {
        const age = personAges.get(acct.personId) ?? 0;
        if (age >= params.rmd_start_age && acct.balance > 0) {
          totalRmd += accountRmd(acct.balance, age);
        }
      }
    }

    // ── Step 5: Standard deduction (inflation-indexed) ──
    const standardDeduction = params.standard_deduction * J[t];

    // ── Step 6: Tax on guaranteed income (RMD included per spreadsheet AO formula) ──
    // AO formula: (SS×ss_frac + Pension×p_frac + Annuity×ann_frac + RMD) - stdDed
    // "Other" income (e.g. consulting) is NOT in AO — it reduces the gap via totalFixedIncome
    // but is not taxed via this path (consistent with spreadsheet formula).
    const grossGuaranteedIncome =
      incomeResult.ssIncome +
      incomeResult.pensionIncome +
      incomeResult.annuityTaxablePortion +
      totalRmd;

    const guaranteedTax = taxEngine.calculate({
      grossIncome: grossGuaranteedIncome,
      ssIncome: incomeResult.ssIncome,
      pensionIncome: incomeResult.pensionIncome,
      annuityTaxablePortion: incomeResult.annuityTaxablePortion,
      rmds: totalRmd,
      standardDeduction,
      taxableGains: 0,
      year,
      inflationIndex: J[t],
    });

    // ── Step 7: Cash reserve ──
    const crResult = updateCashReserve(
      cashReserve,
      params.cash_reserve_rate.value,
      incomeResult.totalFixedIncome,
      spendingResult.totalSpending,
      guaranteedTax.taxOwed,
      params.cash_reserve_enabled.value,
    );
    cashReserve = crResult.cashReserve;

    // ── Step 8: Portfolio withdrawals (if gap exists) ──
    if (crResult.portfolioGap > 0 && !depleted) {
      const withdrawalResult = executeWithdrawals(
        accounts,
        crResult.portfolioGap,
        params.effective_income_tax_rate.value,
        params.capital_gains_rate,
        params.rmd_start_age,
        personAges,
      );

      accounts = withdrawalResult.accounts;

      // After-tax RMD proceeds go to the taxable account (reinvestment).
      // The spreadsheet's AS formula excludes RMD from AB — the money flows to
      // taxable reinvestment, not the cash reserve.
      if (withdrawalResult.afterTaxRmd > 0) {
        const taxableAcct = accounts
          .filter(a => a.accountType === 'taxable')
          .sort((a, b) => a.sortOrder - b.sortOrder)[0];
        if (taxableAcct) {
          taxableAcct.balance += withdrawalResult.afterTaxRmd;
        } else {
          cashReserve += withdrawalResult.afterTaxRmd;
        }
      }

      if (withdrawalResult.depleted) {
        depleted = true;
        depletionYear = year;
      }
    } else if (!depleted && totalRmd > 0) {
      // No spending gap — still force RMD withdrawal (IRS requirement)
      const withdrawalResult = executeWithdrawals(
        accounts, 0,
        params.effective_income_tax_rate.value,
        params.capital_gains_rate,
        params.rmd_start_age,
        personAges,
      );
      accounts = withdrawalResult.accounts;

      // After-tax RMD proceeds go to the taxable account (reinvestment).
      if (withdrawalResult.afterTaxRmd > 0) {
        const taxableAcct = accounts
          .filter(a => a.accountType === 'taxable')
          .sort((a, b) => a.sortOrder - b.sortOrder)[0];
        if (taxableAcct) {
          taxableAcct.balance += withdrawalResult.afterTaxRmd;
        } else {
          cashReserve += withdrawalResult.afterTaxRmd;
        }
      }
    }
    } // end if (!preRetirement)

    // ── Capture year snapshot for time-series chart ──
    if (captureSnapshots) {
      captureSnapshots.push({
        year,
        age: ageInYear(input.persons[0].birthDate, year),
        portfolioBalance: totalPortfolioBalance(accounts),
        cashReserve,
        totalIncome: incomeResult.totalFixedIncome,
        totalSpending: spendingResult.totalSpending,
        inflationIndex: J[t],
      });
    }

    priorYearRealReturn = realReturn;
  }

  const finalBalance = totalPortfolioBalance(accounts) + cashReserve;

  return { finalBalance, depleted, depletionYear };
}

// ── Single-trial runner for time-series chart ───────────────────────────

import type { DetailedTrialOutput } from './types';

/** Run a single parametric trial and capture year-by-year snapshots for charting. */
export function runSingleParametricTrial(
  input: SimulationInput,
  seed: number | null,
): DetailedTrialOutput {
  const params = input.simParams;
  const rng = createRng(seed);
  const taxEngine: TaxEngine = createTaxEngine(input.taxEngineId, params);

  const maxPlanYear = Math.max(...input.persons.map(p => p.planThroughYear));
  const horizonYears = maxPlanYear - input.currentYear + 1;
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));

  const inflationRates: number[] = [];
  const equityReturns: number[] = [];
  const bondReturns: number[] = [];
  for (let t = 0; t < horizonYears; t++) {
    inflationRates.push(normalDraw(rng, params.inflation_mean.value, params.inflation_stddev.value));
    equityReturns.push(normalDraw(rng, params.equity_mean.value, params.equity_stddev.value));
    bondReturns.push(normalDraw(rng, params.bond_mean.value, params.bond_stddev.value));
  }

  const yearSnapshots: YearSnapshot[] = [];
  const result = runTrialWithReturns(
    input, params, horizonYears, maxPlanYear, earliestRetirement,
    equityReturns, bondReturns, inflationRates, taxEngine, yearSnapshots,
  );

  return { trialNum: 0, ...result, yearSnapshots };
}

// ── Statistics ──────────────────────────────────────────────────────────

export function computeStats(trials: TrialOutput[]): SimulationOutput {
  const n = trials.length;
  const balances = trials.map(t => t.finalBalance).sort((a, b) => a - b);

  const failedTrials = trials.filter(t => t.depleted);
  const failureCount = failedTrials.length;
  const successRate = (n - failureCount) / n;

  const sum = balances.reduce((s, b) => s + b, 0);
  const meanBalance = sum / n;

  const percentile = (p: number) => {
    const idx = Math.max(0, Math.ceil(p * n) - 1);
    return balances[idx];
  };

  let medianDepletionYear: number | null = null;
  if (failedTrials.length > 0) {
    const depYears = failedTrials
      .map(t => t.depletionYear!)
      .sort((a, b) => a - b);
    const mid = Math.floor(depYears.length / 2);
    medianDepletionYear = depYears.length % 2 === 0
      ? Math.round((depYears[mid - 1] + depYears[mid]) / 2)
      : depYears[mid];
  }

  return {
    trialCount: n,
    successRate,
    medianBalance: percentile(0.5),
    p10Balance: percentile(0.1),
    p25Balance: percentile(0.25),
    p75Balance: percentile(0.75),
    p90Balance: percentile(0.9),
    meanBalance,
    minBalance: balances[0],
    maxBalance: balances[n - 1],
    failureCount,
    medianDepletionYear,
    trials,
  };
}
