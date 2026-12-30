// TypeScript types mirroring the SQLite schema (specification sections 3.1–3.9)

export type Annotated<T> = { value: T; note: string | null };

export interface SimParams {
  // Tweakable — Quick Inputs panel
  equity_mean: Annotated<number>;
  equity_stddev: Annotated<number>;
  bond_mean: Annotated<number>;
  bond_stddev: Annotated<number>;
  inflation_mean: Annotated<number>;
  inflation_stddev: Annotated<number>;
  healthcare_inflation_rate: Annotated<number>;
  healthcare_premium: Annotated<number>;
  ss_cola_effectiveness: Annotated<number>;
  effective_income_tax_rate: Annotated<number>;
  spending_flexibility_pct: Annotated<number>;
  survivor_spending_drop: Annotated<number>;
  healthcare_premium_vs_cpi: Annotated<number>;
  cash_reserve_enabled: Annotated<boolean>;
  cash_reserve_rate: Annotated<number>;
  starting_cash_reserve: Annotated<number>;
  // Plain scalars
  pre_retirement_equity_alloc: number;
  post_retirement_equity_alloc: number;
  withdrawal_order: string;
  rmd_start_age: number;
  standard_deduction: number;
  ss_taxable_fraction: number;
  pension_taxable_fraction: number;
  annuity_taxable_fraction: number;
  capital_gains_rate: number;
  state_income_tax_rate: number;
  spending_start_year: number | null;
  spending_phasedown_year: number | null;
  spending_phasedown_pct: number;
  trial_count: number;
  bootstrap_block_length: number;
  random_seed: number | null;
  inflation_source_historical: string;
}

// 3.1 scenarios
export interface ScenarioListItem {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
  household_type: 'Single' | 'Couple';
  current_year: number;
  active_budget_tier: 'targeted' | 'fallback' | 'lean';
  last_run_at: string | null;
  last_success_rate: number | null;
}

export interface Scenario {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
  household_type: 'Single' | 'Couple';
  current_year: number;
  sim_params: string; // JSON string — parse to SimParams
  tax_engine_id: string;
  active_budget_tier: 'targeted' | 'fallback' | 'lean';
  notes: string | null;
  persons: Person[];
  accounts: Account[];
  incomeStreams: IncomeStream[];
  budgetItems: BudgetItem[];
  stockLots: StockLot[];
}

// 3.2 persons
export interface Person {
  id: number;
  scenario_id: number;
  slot: 1 | 2;
  birth_date: string | null;
  retirement_year: number | null;
  plan_through_year: number | null;
  gross_salary: number | null;
  annual_raise_pct: number | null;
  glide_path_year: number | null;
  glide_path_amount: number | null;
  contrib_401k_pct: number;
  contrib_employer_match_pct: number;
  contrib_employer_match_cap: number;
  contrib_ira: number;
  contrib_roth_ira: number;
  contrib_taxable: number;
  auto_escalation_rate: number;
  contrib_target_account_id: number | null;
  rmd_start_age: number | null;
}

// 3.3 accounts
export type AccountType = '401k' | 'ira' | 'roth_401k' | 'roth_ira' | 'taxable';

export interface Account {
  id: number;
  person_id: number;
  scenario_id: number;
  account_type: AccountType;
  label: string | null;
  balance: number;
  equity_alloc_pct: number | null;
  cost_basis: number | null;
  sort_order: number;
}

// 3.4 income_streams
export type IncomeStreamType = 'ss' | 'pension' | 'annuity' | 'other';
export type AnnuityType = 'qualified' | 'non_qualified' | 'roth';

export interface IncomeStream {
  id: number;
  scenario_id: number;
  person_id: number | null;
  type: IncomeStreamType;
  label: string | null;
  amount: number | null;
  start_year: number | null;
  end_year: number | null;
  has_cola: number;
  cola_effectiveness: number;
  survivor_pct: number | null;
  annuity_type: AnnuityType | null;
  annuity_cost_basis: number | null;
  annuity_expected_return: number | null;
  annuity_basis_recovered: number;
  sort_order: number;
}

// 3.5 budget_items
export type BudgetCategory = 'essentials' | 'healthcare' | 'discretionary' | 'giving';

export interface BudgetItem {
  id: number;
  scenario_id: number;
  category: BudgetCategory;
  label: string | null;
  amount_targeted: number;
  amount_fallback: number;
  amount_lean: number;
  notes: string | null;
  sort_order: number;
}

// 3.6 stock_lots
export type LotType = 'vested' | 'unvested';

export interface StockLot {
  id: number;
  scenario_id: number;
  lot_type: LotType;
  acquisition_date: string | null;
  vest_date: string | null;
  shares: number | null;
  cost_basis_per_share: number | null;
  assumed_price: number | null;
  sale_year: number | null;
  withholding_pct: number | null;
  sell_on_vest: number;
  loss_carryforward: number | null;
  /** Explicit capital-gains term; null = derive from holding period. */
  term: 'Long' | 'Short' | null;
  sort_order: number;
}

// 3.7 simulation_runs
export interface SimulationRun {
  id: number;
  scenario_id: number;
  ran_at: string;
  engine: 'parametric' | 'historical';
  tax_engine_id: string;
  inputs_snapshot: string; // JSON
  trial_count: number;
  success_rate: number;
  median_balance: number;
  p10_balance: number;
  p25_balance: number;
  p75_balance: number;
  p90_balance: number;
  mean_balance: number;
  min_balance: number;
  max_balance: number;
  failure_count: number;
  median_depletion_year: string | null;
  note: string | null;
}

// 3.8 trial_results
export interface TrialResult {
  id: number;
  run_id: number;
  trial_num: number;
  final_balance: number;
  depleted: number;
  depletion_year: number | null;
}

// 3.9 historical_data
export interface HistoricalDataRow {
  year: number;
  equity_return: number;
  bond_return: number;
  cpi: number;
}
