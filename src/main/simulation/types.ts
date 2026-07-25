// Simulation engine types — shared across parametric and historical engines

import type { Account, IncomeStream, Person, SimParams } from '../../renderer/types/models';

// ── Input assembly ──────────────────────────────────────────────────────

/** Fully resolved inputs passed to the engine. Assembled from DB rows. */
export interface SimulationInput {
  currentYear: number;
  householdType: 'Single' | 'Couple';
  activeBudgetTier: 'targeted' | 'fallback' | 'lean';
  simParams: SimParams;
  persons: PersonInput[];
  accounts: AccountInput[];
  incomeStreams: IncomeStreamInput[];
  baseSpending: number;        // annual, today's dollars (from budget)
  healthcareSpending: number;  // annual healthcare category total, today's dollars
  baseSpendingTotal?: number;   // New: same as baseSpending, for clarity
  healthcareSpendingTotal?: number; // New: same as healthcareSpending, for clarity
  taxEngineId: string;
  rsuDepositsByYear?: Record<number, number>;
  // Key = calendar year (e.g. 2027), value = net dollar amount deposited to taxable brokerage
  // These are fixed nominal amounts -- no inflation adjustment, no COLA, not income
  // They flow directly into the taxable brokerage balance as a contribution
}

export interface PersonInput {
  id: number;
  slot: 1 | 2;
  birthDate: string;       // ISO date
  retirementYear: number;
  planThroughYear: number;
  grossSalary: number;
  annualRaisePct: number;
  glidePathYear: number | null;
  glidePathAmount: number | null;
  contrib401kPct: number;
  contribEmployerMatchPct: number;
  contribEmployerMatchCap: number;
  contribIra: number;
  contribRothIra: number;
  contribTaxable: number;
  autoEscalationRate: number;
  contribTargetAccountId: number | null;
  rmdStartAge: number;  // per-person RMD start age (IRS-derived or user override)
}

export interface AccountInput {
  id: number;
  personId: number;
  accountType: '401k' | 'ira' | 'roth_401k' | 'roth_ira' | 'taxable';
  label: string | null;
  balance: number;
  equityAllocPct: number | null;  // null → use scenario default
  costBasis: number | null;
  sortOrder: number;
}

export interface IncomeStreamInput {
  id: number;
  personId: number | null;
  type: 'ss' | 'pension' | 'annuity' | 'other';
  label: string | null;
  amount: number;
  startYear: number;
  endYear: number | null;
  hasCola: boolean;
  colaEffectiveness: number;
  survivorPct: number | null;
  annuityType: 'qualified' | 'non_qualified' | 'roth' | null;
  annuityCostBasis: number | null;
  annuityExpectedReturn: number | null;
  annuityBasisRecovered: number;
}

// ── Internal year-level state ───────────────────────────────────────────

export interface AccountState {
  id: number;
  personId: number;
  accountType: '401k' | 'ira' | 'roth_401k' | 'roth_ira' | 'taxable';
  balance: number;
  costBasis: number;
  equityAllocPct: number | null;
  sortOrder: number;
}

export interface IncomeStreamState {
  id: number;
  personId: number | null;
  type: 'ss' | 'pension' | 'annuity' | 'other';
  amount: number;           // base amount (today's dollars)
  startYear: number;
  endYear: number | null;
  hasCola: boolean;
  colaEffectiveness: number;
  survivorPct: number | null;
  annuityType: 'qualified' | 'non_qualified' | 'roth' | null;
  annuityCostBasis: number | null;
  annuityExpectedReturn: number | null;
  basisRecovered: number;
}

// ── Output shapes ───────────────────────────────────────────────────────

/** Year-level snapshot for time-series chart */
export interface YearSnapshot {
  year: number;
  age: number;                  // primary person's age
  portfolioBalance: number;     // total invested balance (all accounts)
  cashReserve: number;
  totalIncome: number;          // total guaranteed income
  totalSpending: number;        // base + healthcare spending
  inflationIndex: number;
  // Optional debug/audit fields used by deterministic verification tests.
  phase?: 'Working' | 'Retired';
  blendedReturn?: number;
  realReturn?: number;
  portfolioGap?: number;
  guaranteedTax?: number;
}

export interface TrialOutput {
  trialNum: number;
  finalBalance: number;
  depleted: boolean;
  depletionYear: number | null;
}

/** Extended trial output with year-level snapshots for time-series visualization */
export interface DetailedTrialOutput extends TrialOutput {
  yearSnapshots: YearSnapshot[];
}

export interface SimulationOutput {
  trialCount: number;
  successRate: number;
  medianBalance: number;
  p10Balance: number;
  p25Balance: number;
  p75Balance: number;
  p90Balance: number;
  meanBalance: number;
  minBalance: number;
  maxBalance: number;
  failureCount: number;
  medianDepletionYear: number | null;
  trials: TrialOutput[];
}

// ── Progress event (sent via IPC every 50 trials) ───────────────────────

export interface SimulationProgress {
  completedTrials: number;
  totalTrials: number;
}
