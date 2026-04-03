// 12.1 Cumulative Inflation Index

/**
 * Builds the cumulative inflation index array.
 * J[0] = 1.0, J[t] = J[t-1] * (1 + inflationRate[t])
 */
export function buildInflationIndex(inflationRates: number[]): number[] {
  const J = new Array<number>(inflationRates.length + 1);
  J[0] = 1.0;
  for (let t = 0; t < inflationRates.length; t++) {
    J[t + 1] = J[t] * (1 + inflationRates[t]);
  }
  return J;
}
