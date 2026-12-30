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
import { parseBirthYear } from './birth-year';
import { createTaxEngine } from './tax-engine/factory';
import type { TaxEngine } from './tax-engine/interface';

export interface DeterministicSequencePoint {
  equityReturn: number;
  bondReturn: number;
  inflation: number;
}

function expandDeterministicSeries(
  sequence: DeterministicSequencePoint[],
  horizonYears: number,
): { equityReturns: number[]; bondReturns: number[]; inflationRates: number[] } {
  const last = sequence[sequence.length - 1] ?? { equityReturn: 0, bondReturn: 0, inflation: 0 };
  const equityReturns = Array.from({ length: horizonYears }, (_, t) => sequence[t]?.equityReturn ?? last.equityReturn);
  const bondReturns = Array.from({ length: horizonYears }, (_, t) => sequence[t]?.bondReturn ?? last.bondReturn);
  const inflationRates = Array.from({ length: horizonYears }, (_, t) => sequence[t]?.inflation ?? last.inflation);
  return { equityReturns, bondReturns, inflationRates };
}

// ── Random number utilities ─────────────────────────────────────────────

/** Seeded PRNG (splitmix32). Pass null seed for Math.random() fallback. */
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
  // parseBirthYear avoids the UTC-parse/local-getFullYear drift that would
  // inflate ages by one for Jan-1 birth dates west of UTC (see birth-year.ts).
  const birthYear = parseBirthYear(birthDate);
  return birthYear === null ? NaN : year - birthYear;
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
    survivorPct: s.survivorPct,
    annuityType: s.annuityType,
    annuityCostBasis: s.annuityCostBasis,
    annuityExpectedReturn: s.annuityExpectedReturn,
    basisRecovered: s.annuityBasisRecovered,
  }));
}

// ── Input validation ────────────────────────────────────────────────────

/**
 * Guards against structurally invalid simulation inputs that would otherwise
 * produce NaN results, hangs, or opaque crashes deep inside the trial loop.
 * sim_params can reach the engine unvalidated (e.g. via JSON import), so the
 * engine must not trust it.
 */
export function validateSimulationInput(input: SimulationInput, trialCount: number): void {
  if (!input.persons || input.persons.length === 0) {
    throw new Error('Simulation input has no persons configured for this scenario.');
  }
  if (!Number.isFinite(trialCount) || trialCount < 1) {
    throw new Error(`Invalid trial count (${trialCount}): must be at least 1.`);
  }
  const maxPlanYear = Math.max(...input.persons.map(p => p.planThroughYear));
  if (!Number.isFinite(maxPlanYear) || maxPlanYear < input.currentYear) {
    throw new Error(
      `Invalid planning horizon: plan-through year (${maxPlanYear}) is before the current year (${input.currentYear}).`,
    );
  }
}

// ── Core engine ─────────────────────────────────────────────────────────

export function runParametricSimulation(
  input: SimulationInput,
  onProgress?: (progress: SimulationProgress) => void,
  deterministicSequence?: DeterministicSequencePoint[],
): SimulationOutput {
  const params = input.simParams;
  const trialCount = params.trial_count;
  validateSimulationInput(input, trialCount);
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
    let inflationRates: number[];
    let equityReturns: number[];
    let bondReturns: number[];

    if (deterministicSequence && deterministicSequence.length > 0) {
      const expanded = expandDeterministicSeries(deterministicSequence, horizonYears);
      inflationRates = expanded.inflationRates;
      equityReturns = expanded.equityReturns;
      bondReturns = expanded.bondReturns;
    } else {
      // Draw random series for this trial
      inflationRates = [];
      equityReturns = [];
      bondReturns = [];
      for (let t = 0; t < horizonYears; t++) {
        inflationRates.push(normalDraw(rng, params.inflation_mean.value, params.inflation_stddev.value));
        equityReturns.push(normalDraw(rng, params.equity_mean.value, params.equity_stddev.value));
        bondReturns.push(normalDraw(rng, params.bond_mean.value, params.bond_stddev.value));
      }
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

  // spending_start_year decouples when household spending/draws begin from individual retirement dates.
  // Defaults to earliestRetirement (backward compatible with single-person and same-retirement-year couples).
  const spendingStartYear = params.spending_start_year ?? earliestRetirement;

  // Initialise mutable state
  let accounts = initAccountStates(input);
  let streams = initStreamStates(input);
  let cashReserve = params.starting_cash_reserve.value;
  let priorYearRealReturn: number | null = null;
  let depleted = false;
  let depletionYear: number | null = null;

  // Person birth-year lookup (used by annuity exclusion-ratio age computation)
  const personBirthYears = new Map<number, number>();
  for (const p of input.persons) {
    if (p.birthDate) {
      const birthYear = parseBirthYear(p.birthDate);
      if (birthYear !== null) personBirthYears.set(p.id, birthYear);
    }
  }

  for (let t = 0; t < horizonYears; t++) {
    const year = input.currentYear + t;
    const preRetirement = year < earliestRetirement;
    const phase: YearSnapshot['phase'] = preRetirement ? 'Working' : 'Retired';

    // Determine alive persons this year
    const alivePersonIds = input.persons
      .filter(p => year <= p.planThroughYear)
      .map(p => p.id);

    // For survivor logic: if couple, and only one alive, get survivorId
    let survivorId: number | null = null;
    if (input.householdType === 'Couple' && alivePersonIds.length === 1) {
      survivorId = alivePersonIds[0];
    }

    // Snapshot START-OF-YEAR (= prior year-end) balances before any mutation.
    // IRS Pub 590-B requires RMDs to be based on the prior December 31
    // balance, so the RMD computation below reads from this snapshot rather
    // than the post-return balances (review Dec 2026: the engine previously
    // computed RMDs on post-return balances, diverging from the IRS rule).
    const startOfYearBalances = new Map<number, number>();
    for (const acct of accounts) startOfYearBalances.set(acct.id, acct.balance);

    // ── Step 1: Investment returns ──
    const defaultEquityAlloc = preRetirement
      ? params.pre_retirement_equity_alloc
      : params.post_retirement_equity_alloc;

    const returnResult = applyReturns(
      accounts, equityReturns[t], bondReturns[t],
      defaultEquityAlloc, preRetirement, params.pre_retirement_equity_alloc,
    );
    accounts = returnResult.accounts;
    const blendedReturn = returnResult.blendedReturn;

    // ── Step 2: Pre-retirement contributions ──
    // applyContributions guards per-person by retirementYear, so call it every year.
    // The outer preRetirement guard was removed — it incorrectly stopped Person 1's
    // contributions when Person 2 retired first.
    for (const person of input.persons) {
      accounts = applyContributions(person, accounts, year, input.currentYear);
    }

    // ── Step 2b: RSU deposits ──
    // RSU deposits are direct contributions to taxable brokerage (column R in spreadsheet)
    // They are fixed nominal amounts -- no inflation adjustment, not part of fixed income
    const rsuDeposit = input.rsuDepositsByYear?.[year] ?? 0;
    if (rsuDeposit > 0) {
      for (const acct of accounts) {
        if (acct.accountType === 'taxable') {
          acct.balance += rsuDeposit;
          break;
        }
      }
    }

    // Real return for spending flexibility trigger
    const realReturn = blendedReturn - inflationRates[t];

    // ── Step 3: Compute income with survivor SS logic ──
    const incomeResult = computeYearIncome(
      streams, year, input.currentYear, J,
      params.ss_cola_effectiveness.value,
      params.ss_taxable_fraction,
      params.pension_taxable_fraction,
      { alivePersonIds, survivorId, personBirthYears }
    );
    streams = incomeResult.updatedStreams;

    // ── Step 4: Compute spending ──
    // Healthcare inflates from simulation start (t=0). The $18,470 value is in 2026 dollars,
    // so it will be higher by the time retirement starts in 2028.
    // HC is zeroed pre-retirement, but t keeps compounding so retirement-year amount is correct.
    // Survivor spending drop (sheet AC): for a Couple, base spending is
    // scaled by (1 − drop) once one spouse's plan-through year has passed —
    // alivePersonIds.length === 1 is exactly that state (year > MIN of the
    // two plan-through years). Legacy scenarios predating the param get the
    // sheet's 0.15 default.
    const survivorDropPct = input.householdType === 'Couple' && alivePersonIds.length === 1
      ? (params.survivor_spending_drop?.value ?? 0.15)
      : 0;
    const spendingResult = computeYearSpending(
      year < spendingStartYear ? 0 : input.baseSpending,
      year < spendingStartYear ? 0 : input.healthcareSpending,
      J[t],
      params.healthcare_inflation_rate.value,
      t,  // years since simulation start (2026 budget dollars)
      params.spending_phasedown_year,
      params.spending_phasedown_pct,
      survivorDropPct,
      year,
      params.spending_flexibility_pct.value,
      priorYearRealReturn,
      maxPlanYear,
    );

    // ── Steps 5–8: tax and withdrawals apply post-retirement ──
    // Cash reserve still updates pre-retirement from fixed-income surplus/deficit.
    let guaranteedTaxOwed = 0;
    let portfolioGap = 0;

    if (year >= spendingStartYear) {
    // Build person age map (shared by RMD pre-computation and withdrawal sequencing)
    const personAges = new Map<number, number>();
    for (const p of input.persons) {
      personAges.set(p.id, ageInYear(p.birthDate, year));
    }

    // Build per-person RMD start age map
    const personRmdStartAges = new Map<number, number>();
    for (const p of input.persons) {
      personRmdStartAges.set(p.id, p.rmdStartAge);
    }

    // Pre-compute total RMD — included in the guaranteed income tax base (AO)
    // matching the spreadsheet formula: tax on (SS + pension + annuity + RMD - stdDed).
    // Basis: START-OF-YEAR (prior year-end) balances per IRS Pub 590-B — the
    // same figure is passed to executeWithdrawals as the RMD floor, so the tax
    // base and the withdrawal floor can never disagree.
    let totalRmd = 0;
    for (const acct of accounts) {
      if (acct.accountType === '401k' || acct.accountType === 'ira') {
        const age = personAges.get(acct.personId) ?? 0;
        const rmdStartAge = personRmdStartAges.get(acct.personId) ?? 73;
        const startYrBalance = startOfYearBalances.get(acct.id) ?? 0;
        if (age >= rmdStartAge && startYrBalance > 0) {
          totalRmd += accountRmd(startYrBalance, age);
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
    guaranteedTaxOwed = guaranteedTax.taxOwed;
    portfolioGap = crResult.portfolioGap;

    // ── Step 8: Portfolio withdrawals (if gap exists) ──
    if (crResult.portfolioGap > 0 && !depleted) {
      const withdrawalResult = executeWithdrawals(
        accounts,
        crResult.portfolioGap,
        params.effective_income_tax_rate.value,
        params.capital_gains_rate,
        personRmdStartAges,
        personAges,
        totalRmd,  // start-of-year basis — same figure as the AO tax base
      );

      accounts = withdrawalResult.accounts;

      // Full RMD proceeds go to the taxable account (reinvestment). The RMD
      // tax is charged exactly once — via the AO guaranteed-income base above
      // (cash reserve / gap) — so no haircut is applied to the proceeds.
      if (withdrawalResult.rmdProceeds > 0) {
        const taxableAcct = accounts
          .filter(a => a.accountType === 'taxable')
          .sort((a, b) => a.sortOrder - b.sortOrder)[0];
        if (taxableAcct) {
          taxableAcct.balance += withdrawalResult.rmdProceeds;
        } else {
          cashReserve += withdrawalResult.rmdProceeds;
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
        personRmdStartAges,
        personAges,
        totalRmd,
      );
      accounts = withdrawalResult.accounts;

      // Full RMD proceeds → taxable reinvestment (see gap-path comment).
      if (withdrawalResult.rmdProceeds > 0) {
        const taxableAcct = accounts
          .filter(a => a.accountType === 'taxable')
          .sort((a, b) => a.sortOrder - b.sortOrder)[0];
        if (taxableAcct) {
          taxableAcct.balance += withdrawalResult.rmdProceeds;
        } else {
          cashReserve += withdrawalResult.rmdProceeds;
        }
      }
    }
    } // end if (year >= spendingStartYear)

    if (year < spendingStartYear) {
      const crResult = updateCashReserve(
        cashReserve,
        params.cash_reserve_rate.value,
        incomeResult.totalFixedIncome,
        spendingResult.totalSpending,
        0,
        params.cash_reserve_enabled.value,
      );
      cashReserve = crResult.cashReserve;
      portfolioGap = crResult.portfolioGap;
    }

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
        phase,
        blendedReturn,
        realReturn,
        portfolioGap,
        guaranteedTax: guaranteedTaxOwed,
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
  deterministicSequence?: DeterministicSequencePoint[],
): DetailedTrialOutput {
  const params = input.simParams;
  validateSimulationInput(input, 1);
  const rng = createRng(seed);
  const taxEngine: TaxEngine = createTaxEngine(input.taxEngineId, params);

  const maxPlanYear = Math.max(...input.persons.map(p => p.planThroughYear));
  const horizonYears = maxPlanYear - input.currentYear + 1;
  const earliestRetirement = Math.min(...input.persons.map(p => p.retirementYear));

  let inflationRates: number[];
  let equityReturns: number[];
  let bondReturns: number[];

  if (deterministicSequence && deterministicSequence.length > 0) {
    const expanded = expandDeterministicSeries(deterministicSequence, horizonYears);
    inflationRates = expanded.inflationRates;
    equityReturns = expanded.equityReturns;
    bondReturns = expanded.bondReturns;
  } else {
    inflationRates = [];
    equityReturns = [];
    bondReturns = [];
    for (let t = 0; t < horizonYears; t++) {
      inflationRates.push(normalDraw(rng, params.inflation_mean.value, params.inflation_stddev.value));
      equityReturns.push(normalDraw(rng, params.equity_mean.value, params.equity_stddev.value));
      bondReturns.push(normalDraw(rng, params.bond_mean.value, params.bond_stddev.value));
    }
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
  if (n === 0) {
    throw new Error('computeStats called with zero trials.');
  }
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
