// FlatRateTaxEngine — v1.0 implementation (spec section 4.3)
// Returns effectiveIncomeTaxRate * (grossIncome - standardDeduction)

import type { TaxEngine, TaxInputs, TaxResult } from './interface';

export class FlatRateTaxEngine implements TaxEngine {
  constructor(
    private readonly effectiveIncomeTaxRate: number,
    private readonly capitalGainsRate: number,
    private readonly stateIncomeTaxRate: number,
  ) {}

  calculate(inputs: TaxInputs): TaxResult {
    const taxableIncome = Math.max(0, inputs.grossIncome - inputs.standardDeduction);
    const federalTax = taxableIncome * this.effectiveIncomeTaxRate;
    const stateTax = taxableIncome * this.stateIncomeTaxRate;
    const capitalGainsTax = Math.max(0, inputs.taxableGains) * this.capitalGainsRate;

    const taxOwed = federalTax + stateTax + capitalGainsTax;
    const totalIncome = inputs.grossIncome + inputs.taxableGains;
    const effectiveRate = totalIncome > 0 ? taxOwed / totalIncome : 0;

    return { taxOwed, effectiveRate };
  }
}
