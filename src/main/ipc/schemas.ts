// Centralized schema validation for IPC upsert handlers
// Uses Zod for type and range validation
import { z } from 'zod';

export const PersonSchema = z.object({
  scenario_id: z.number().int().positive(),
  slot: z.number().int().min(1).max(2),
  birth_date: z.string().optional(),
  retirement_year: z.number().int().optional(),
  plan_through_year: z.number().int().optional(),
  gross_salary: z.number().optional(),
  annual_raise_pct: z.number().optional(),
  glide_path_year: z.number().int().optional(),
  glide_path_amount: z.number().optional(),
  contrib_401k_pct: z.number().optional(),
  contrib_employer_match_pct: z.number().optional(),
  contrib_employer_match_cap: z.number().optional(),
  contrib_ira: z.number().optional(),
  contrib_roth_ira: z.number().optional(),
  contrib_taxable: z.number().optional(),
  auto_escalation_rate: z.number().optional(),
  contrib_target_account_id: z.number().int().optional(),
  rmd_start_age: z.number().int().optional().nullable(),
});

export const AccountSchema = z.object({
  person_id: z.number().int().positive(),
  scenario_id: z.number().int().positive(),
  account_type: z.string(),
  label: z.string().optional(),
  balance: z.number().optional(),
  equity_alloc_pct: z.number().optional(),
  cost_basis: z.number().optional(),
  sort_order: z.number().int().optional(),
});

/** Convert the schema's optional boolean to the INTEGER 0/1 the DB column expects. */
export function hasColaToInt(hasCola: boolean | undefined): number {
  return hasCola ? 1 : 0;
}

export const IncomeStreamSchema = z.object({
  scenario_id: z.number().int().positive(),
  person_id: z.number().int().optional(),
  type: z.string(),
  label: z.string().optional(),
  amount: z.number().optional(),
  start_year: z.number().int().optional(),
  end_year: z.number().int().optional(),
  has_cola: z.boolean().optional(),
  cola_effectiveness: z.number().optional(),
  survivor_pct: z.number().optional(),
  annuity_type: z.string().optional(),
  annuity_cost_basis: z.number().optional(),
  annuity_expected_return: z.number().optional(),
  annuity_basis_recovered: z.number().optional(),
  sort_order: z.number().int().optional(),
});

export const BudgetItemSchema = z.object({
  scenario_id: z.number().int().positive(),
  category: z.string(),
  label: z.string().optional(),
  amount_targeted: z.number().optional(),
  amount_fallback: z.number().optional(),
  amount_lean: z.number().optional(),
  notes: z.string().optional(),
  sort_order: z.number().int().optional(),
});

export const StockLotSchema = z.object({
  scenario_id: z.number().int().positive(),
  lot_type: z.string(),
  acquisition_date: z.string().optional(),
  vest_date: z.string().optional(),
  shares: z.number().optional(),
  cost_basis_per_share: z.number().optional(),
  assumed_price: z.number().optional(),
  sale_year: z.number().int().optional(),
  withholding_pct: z.number().optional(),
  sell_on_vest: z.boolean().optional(),
  loss_carryforward: z.number().optional(),
  // Explicit capital-gains term; null/absent = derive from holding period.
  term: z.union([z.literal('Long'), z.literal('Short')]).nullish(),
  sort_order: z.number().int().optional(),
});
