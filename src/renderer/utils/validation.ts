/**
 * Input validation rules for all numeric fields in the app
 * Defines valid ranges and provides validation feedback
 */

export interface ValidationRule {
  min?: number;
  max?: number;
  step?: number;
  warnMin?: number;
  warnMax?: number;
  format?: 'decimal' | 'percent' | 'currency' | 'year' | 'count';
  description: string;
  warning?: string;
}

export const VALIDATION_RULES: Record<string, ValidationRule> = {
  // Equity allocation fields (0-100%)
  equity_alloc_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Equity allocation must be between 0% and 100%',
  },
  pre_retirement_equity_alloc: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Pre-retirement equity allocation must be between 0% and 100%',
  },
  post_retirement_equity_alloc: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Post-retirement equity allocation must be between 0% and 100%',
  },

  // COLA/effectiveness (0-100%)
  cola_effectiveness: {
    min: 0,
    max: 100,
    step: 0.1,
    format: 'percent',
    description: 'COLA effectiveness must be between 0% and 100%',
  },
  ss_cola_effectiveness: {
    min: 0,
    max: 100,
    step: 0.1,
    format: 'percent',
    description: 'Social Security COLA effectiveness must be between 0% and 100%',
  },

  survivor_spending_drop: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Survivor spending drop must be between 0% and 100%',
  },

  // Survivor percentage (0-100%)
  survivor_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Survivor percentage must be between 0% and 100%',
  },

  // Tax rates (0-100%)
  effective_income_tax_rate: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Tax rate must be between 0% and 100%',
  },
  state_income_tax_rate: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'State tax rate must be between 0% and 100%',
  },
  capital_gains_rate: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Capital gains rate must be between 0% and 100%',
  },

  // Spending/flexibility (0-100%)
  spending_flexibility_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Spending flexibility must be between 0% and 100%',
  },

  // Interest/return rates (hard limit: -100% to +100%, warn if unusual)
  cash_reserve_rate: {
    min: -100,
    max: 100,
    warnMin: -5,
    warnMax: 10,
    step: 0.1,
    format: 'percent',
    description: 'Cash reserve rate must be between -100% and +100%',
    warning: 'Cash reserves typically range -5% to 10%',
  },
  equity_mean: {
    min: -100,
    max: 100,
    warnMin: -50,
    warnMax: 50,
    step: 0.1,
    format: 'percent',
    description: 'Equity mean return must be between -100% and +100%',
    warning: 'Equity mean returns typically range -50% to +50%',
  },
  bond_mean: {
    min: -100,
    max: 100,
    warnMin: -10,
    warnMax: 15,
    step: 0.1,
    format: 'percent',
    description: 'Bond mean return must be between -100% and +100%',
    warning: 'Bond mean returns typically range -10% to +15%',
  },
  annuity_expected_return: {
    min: -100,
    max: 100,
    warnMin: -10,
    warnMax: 15,
    step: 0.1,
    format: 'percent',
    description: 'Annuity expected return must be between -100% and +100%',
    warning: 'Annuity returns typically range -10% to +15%',
  },

  // Inflation rates (typically 0-20%)
  inflation_mean: {
    min: 0,
    max: 20,
    format: 'percent',
    description: 'Inflation mean should be between 0% and 20%',
  },
  healthcare_inflation_rate: {
    min: 0,
    max: 20,
    format: 'percent',
    description: 'Healthcare inflation should be between 0% and 20%',
  },

  // Standard deviations (volatility, warn if unusual)
  equity_stddev: {
    min: 0,
    max: 100,
    warnMax: 25,
    step: 0.1,
    format: 'percent',
    description: 'Equity volatility must be between 0% and 100%',
    warning: 'Equity volatility typically ranges 15-25%',
  },
  bond_stddev: {
    min: 0,
    max: 100,
    warnMax: 15,
    step: 0.1,
    format: 'percent',
    description: 'Bond volatility must be between 0% and 100%',
    warning: 'Bond volatility typically ranges 5-15%',
  },
  inflation_stddev: {
    min: 0,
    max: 100,
    warnMax: 5,
    step: 0.1,
    format: 'percent',
    description: 'Inflation volatility must be between 0% and 100%',
    warning: 'Inflation volatility typically ranges 1-5%',
  },

  // Withholding percentage (0-100%)
  withholding_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Withholding percentage must be between 0% and 100%',
  },

  // Income stream amount (>= 0, warn if very high)
  amount: {
    min: 0,
    warnMax: 1000000,
    format: 'currency',
    description: 'Income amount must be >= $0',
    warning: 'Amount > $1M/month is very unusual',
  },

  // Budget amounts (>= 0, warn if very high)
  amount_targeted: {
    min: 0,
    warnMax: 10000000,
    format: 'currency',
    description: 'Budget amount must be >= $0',
    warning: 'Amount > $10M/month is unusual',
  },
  amount_fallback: {
    min: 0,
    warnMax: 10000000,
    format: 'currency',
    description: 'Budget amount must be >= $0',
    warning: 'Amount > $10M/month is unusual',
  },
  amount_lean: {
    min: 0,
    warnMax: 10000000,
    format: 'currency',
    description: 'Budget amount must be >= $0',
    warning: 'Amount > $10M/month is unusual',
  },

  // Balance and amounts (>= 0, warn if very high)
  balance: {
    min: 0,
    warnMax: 10000000,
    format: 'currency',
    description: 'Account balance must be >= $0',
    warning: 'Balance > $10M is unusual for this tool',
  },
  shares: {
    min: 0,
    format: 'count',
    description: 'Number of shares must be >= 0',
  },
  cost_basis_per_share: {
    min: 0,
    format: 'currency',
    description: 'Cost basis per share must be >= $0',
  },
  assumed_price: {
    min: 0,
    format: 'currency',
    description: 'Assumed price must be >= $0',
  },

  // Years (reasonable range)
  // Note: Additional validation needed:
  // - end_year should be >= start_year (validate in component)
  // - Planning horizon > 60 years should warn (validate in component)
  current_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Year must be between 1900 and 2100',
  },
  start_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Start year must be between 1900 and 2100',
    warning: 'End year should be >= start year',
  },
  end_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'End year must be between 1900 and 2100',
    warning: 'Planning beyond age 120 is unusual (verify end year)',
  },
  sale_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Sale year must be between 1900 and 2100',
  },
  spending_start_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Spending start year must be between 1900 and 2100',
  },
  spending_phasedown_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Phase-down year must be between 1900 and 2100',
  },

  // Simulation settings (counts, seeds, etc)
  trial_count: {
    min: 1,
    max: 100000,
    step: 100,
    format: 'count',
    description: 'Trial count must be between 1 and 100,000',
    warning: 'More trials take longer to run',
  },
  bootstrap_block_length: {
    min: 1,
    // The historical dataset spans 1928–2024 (97 rows); blocks longer than
    // the dataset cannot be sampled. The engine clamps defensively, but the
    // UI should not offer values that would be silently truncated.
    max: 97,
    format: 'count',
    description: 'Block length must be between 1 and 97 (the size of the historical dataset)',
  },
  random_seed: {
    min: 0,
    max: 2147483647,
    format: 'count',
    description: 'Random seed must be between 0 and 2,147,483,647',
  },
  spending_phasedown_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Phase-down percentage must be between 0% and 100%',
  },

  // Person/salary fields
  gross_salary: {
    min: 0,
    warnMax: 1000000,
    format: 'currency',
    description: 'Gross salary must be >= $0',
    warning: 'Salary > $1M/year is very unusual',
  },
  annual_raise_pct: {
    min: 0,
    max: 50,
    warnMax: 20,
    step: 0.1,
    format: 'percent',
    description: 'Annual raise must be between 0% and 50%',
    warning: 'Annual raises typically don\'t exceed 20%',
  },
  glide_path_amount: {
    min: 0,
    warnMax: 1000000,
    format: 'currency',
    description: 'Glide path amount must be >= $0',
    warning: 'Glide path > $1M/year is unusual',
  },
  contrib_401k_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: '401k contribution percentage must be between 0% and 100%',
  },
  contrib_employer_match_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Employer match percentage must be between 0% and 100%',
  },
  contrib_employer_match_cap: {
    // Salary FRACTION in storage (0.04 = 4% of salary, per the engine's
    // match formula MIN(employeeContrib, salary × cap)); displayed in
    // percentage points by PersonSection.
    min: 0,
    max: 100,
    warnMax: 25,
    format: 'percent',
    description: 'Employer match cap must be between 0% and 100% of salary',
    warning: 'Match cap above 25% of salary is unusual',
  },
  contrib_ira: {
    min: 0,
    warnMax: 100000,
    format: 'currency',
    description: 'IRA contribution must be >= $0',
    warning: 'IRA contribution > $100k/year is unusual',
  },
  contrib_roth_ira: {
    min: 0,
    warnMax: 100000,
    format: 'currency',
    description: 'Roth IRA contribution must be >= $0',
    warning: 'Roth IRA contribution > $100k/year is unusual',
  },
  contrib_taxable: {
    min: 0,
    warnMax: 1000000,
    format: 'currency',
    description: 'Taxable contribution must be >= $0',
    warning: 'Taxable contribution > $1M/year is unusual',
  },
  auto_escalation_rate: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Auto escalation rate must be between 0% and 100%',
  },
  rmd_start_age: {
    min: 59,
    max: 150,
    warnMin: 72,
    format: 'count',
    description: 'RMD start age must be between 59 and 150',
    warning: 'RMD typically starts at 73 (age 72 in previous years)',
  },
  retirement_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Retirement year must be between 1900 and 2100',
  },
  plan_through_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Plan through year must be between 1900 and 2100',
  },
  glide_path_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Glide path year must be between 1900 and 2100',
  },

  // Stock/lot fields
  loss_carryforward: {
    min: 0,
    warnMax: 10000000,
    format: 'currency',
    description: 'Loss carryforward must be >= $0',
    warning: 'Loss carryforward > $10M is unusual',
  },
};

/**
 * Validate a numeric input against its rules
 * Returns: { valid, error?, warning? }
 */
export function validateNumericInput(
  fieldName: string,
  value: string | number | null | undefined
): { valid: boolean; error?: string; warning?: string } {
  if (value === null || value === undefined || value === '') {
    return { valid: true }; // Empty is allowed (null values are OK)
  }

  const numValue = typeof value === 'string' ? parseFloat(value) : value;

  // Number.isFinite (not isNaN) so Infinity — reachable via parseFloat of
  // strings like "1e999" — is rejected too.
  if (!Number.isFinite(numValue)) {
    return { valid: false, error: 'Must be a valid number' };
  }

  // Table components validate per-row with composite keys like `shares_12`
  // (so each row can display its own error). Fall back to the base field
  // name so those fields still get their min/max rules.
  const rule = VALIDATION_RULES[fieldName]
    ?? VALIDATION_RULES[fieldName.replace(/_\d+$/, '')];
  if (!rule) {
    // No rule defined, allow any number
    return { valid: true };
  }

  // Hard limits (errors)
  if (rule.min !== undefined && numValue < rule.min) {
    return {
      valid: false,
      error: `Must be ≥ ${rule.min}`,
    };
  }

  if (rule.max !== undefined && numValue > rule.max) {
    return {
      valid: false,
      error: `Must be ≤ ${rule.max}`,
    };
  }

  // Soft limits (warnings)
  let warning: string | undefined;
  if (rule.warnMin !== undefined && numValue < rule.warnMin) {
    warning = rule.warning || `Typically ≥ ${rule.warnMin}`;
  }

  if (rule.warnMax !== undefined && numValue > rule.warnMax) {
    warning = rule.warning || `Typically ≤ ${rule.warnMax}`;
  }

  return { valid: true, warning };
}

/**
 * Get validation constraints for a field (for HTML input attributes)
 */
export function getInputConstraints(fieldName: string) {
  const rule = VALIDATION_RULES[fieldName];
  if (!rule) {
    return {};
  }

  return {
    min: rule.min,
    max: rule.max,
    step: rule.step ?? (rule.format === 'decimal' ? 0.01 : 1),
  };
}
