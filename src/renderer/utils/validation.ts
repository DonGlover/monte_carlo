/**
 * Input validation rules for all numeric fields in the app
 * Defines valid ranges and provides validation feedback
 */

export interface ValidationRule {
  min?: number;
  max?: number;
  step?: number;
  format?: 'decimal' | 'percent' | 'currency' | 'year' | 'count';
  description: string;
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

  // COLA/effectiveness (0-1 decimal or 0-100%)
  cola_effectiveness: {
    min: 0,
    max: 1,
    format: 'decimal',
    description: 'COLA effectiveness must be between 0 and 1 (0-100%)',
  },
  ss_cola_effectiveness: {
    min: 0,
    max: 1,
    format: 'decimal',
    description: 'Social Security COLA effectiveness must be between 0 and 1',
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

  // Interest/return rates (typically -50% to 50%)
  cash_reserve_rate: {
    min: -50,
    max: 50,
    format: 'percent',
    description: 'Cash reserve rate should be between -50% and 50%',
  },
  equity_mean: {
    min: -50,
    max: 50,
    format: 'percent',
    description: 'Equity mean return should be realistic (typically -50% to 50%)',
  },
  bond_mean: {
    min: -50,
    max: 50,
    format: 'percent',
    description: 'Bond mean return should be realistic (typically -50% to 50%)',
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

  // Standard deviations (volatility, typically 0-50%)
  equity_stddev: {
    min: 0,
    max: 50,
    format: 'percent',
    description: 'Equity volatility should be between 0% and 50%',
  },
  bond_stddev: {
    min: 0,
    max: 50,
    format: 'percent',
    description: 'Bond volatility should be between 0% and 50%',
  },
  inflation_stddev: {
    min: 0,
    max: 20,
    format: 'percent',
    description: 'Inflation volatility should be between 0% and 20%',
  },

  // Withholding percentage (0-100%)
  withholding_pct: {
    min: 0,
    max: 100,
    format: 'percent',
    description: 'Withholding percentage must be between 0% and 100%',
  },

  // Budget amounts (>= 0)
  amount_targeted: {
    min: 0,
    format: 'currency',
    description: 'Budget amount must be >= $0',
  },
  amount_fallback: {
    min: 0,
    format: 'currency',
    description: 'Budget amount must be >= $0',
  },
  amount_lean: {
    min: 0,
    format: 'currency',
    description: 'Budget amount must be >= $0',
  },

  // Balance and amounts (>= 0)
  balance: {
    min: 0,
    format: 'currency',
    description: 'Account balance must be >= $0',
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
  },
  end_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'End year must be between 1900 and 2100',
  },
  sale_year: {
    min: 1900,
    max: 2100,
    format: 'year',
    description: 'Sale year must be between 1900 and 2100',
  },
};

/**
 * Validate a numeric input against its rules
 */
export function validateNumericInput(
  fieldName: string,
  value: string | number | null | undefined
): { valid: boolean; error?: string } {
  if (value === null || value === undefined || value === '') {
    return { valid: true }; // Empty is allowed (null values are OK)
  }

  const numValue = typeof value === 'string' ? parseFloat(value) : value;

  if (isNaN(numValue)) {
    return { valid: false, error: 'Must be a valid number' };
  }

  const rule = VALIDATION_RULES[fieldName];
  if (!rule) {
    // No rule defined, allow any number
    return { valid: true };
  }

  if (rule.min !== undefined && numValue < rule.min) {
    return {
      valid: false,
      error: `Value must be at least ${rule.min}. ${rule.description}`,
    };
  }

  if (rule.max !== undefined && numValue > rule.max) {
    return {
      valid: false,
      error: `Value must be at most ${rule.max}. ${rule.description}`,
    };
  }

  return { valid: true };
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
