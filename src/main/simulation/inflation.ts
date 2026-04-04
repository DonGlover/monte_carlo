// 12.1 Cumulative Inflation Index

/**
 * Builds the cumulative inflation index array.
 * J[0] = 1 + inflation_rate[0] (matches spreadsheet: J2 = 1 + I2)
 * J[t] = J[t-1] * (1 + inflationRate[t]) for t > 0
 * 
 * Returns array of length inflationRates.length where:
 * J[0] = 1.043157 (for year 2026)
 * J[1] = 1.078137 (for year 2027)
 * etc.
 */
export function buildInflationIndex(inflationRates: number[]): number[] {
  if (inflationRates.length === 0) return [];
  
  const J = new Array<number>(inflationRates.length);
  J[0] = 1 + inflationRates[0];  // Spreadsheet convention: J2 = 1 + I2
  for (let t = 1; t < inflationRates.length; t++) {
    J[t] = J[t - 1] * (1 + inflationRates[t]);
  }
  return J;
}
