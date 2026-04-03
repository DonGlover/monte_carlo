// Tax Engine Factory — returns the correct TaxEngine instance by id

import type { TaxEngine } from './interface';
import { FlatRateTaxEngine } from './flat-rate';
import type { SimParams } from '../../../renderer/types/models';

export function createTaxEngine(taxEngineId: string, params: SimParams): TaxEngine {
  switch (taxEngineId) {
    case 'flat_rate':
      return new FlatRateTaxEngine(
        params.effective_income_tax_rate.value,
        params.capital_gains_rate,
        params.state_income_tax_rate,
      );
    default:
      throw new Error(`Unknown tax engine: ${taxEngineId}`);
  }
}
