// Tax Engine Interface (spec section 4.3)

export interface TaxInputs {
  grossIncome: number;
  ssIncome: number;
  pensionIncome: number;
  annuityTaxablePortion: number;
  rmds: number;
  standardDeduction: number;
  taxableGains: number;
  year: number;
  inflationIndex: number;
}

export interface TaxResult {
  taxOwed: number;
  effectiveRate: number;
}

export interface TaxEngine {
  calculate(inputs: TaxInputs): TaxResult;
}
