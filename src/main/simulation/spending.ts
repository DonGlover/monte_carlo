// 12.5 Spending Flexibility, 12.6 Phase-Down, 12.7 Healthcare Cost

/**
 * 12.6 — Base spending with inflation and optional phase-down.
 * base_spending[t] = base_initial * J[t] [* (1 - phasedown_pct) if at/past phasedown year]
 */
export function baseSpending(
  baseInitial: number,
  inflationIndex: number,   // J[t]
  phasedownYear: number | null,
  phasedownPct: number,
  year: number,
): number {
  let spending = baseInitial * inflationIndex;
  if (phasedownYear !== null && year >= phasedownYear) {
    spending *= (1 - phasedownPct);
  }
  return spending;
}

/**
 * 12.5 — Spending flexibility trigger (lagged, non-compounding).
 * Checks the PRIOR year's real return. If negative, reduce by flexibility %.
 * At t=0 (first year) there is no prior year — no reduction.
 */
export function applySpendingFlexibility(
  baseSp: number,
  flexibilityPct: number,
  priorYearRealReturn: number | null,  // null for t=0
): number {
  if (priorYearRealReturn === null) return baseSp;
  if (priorYearRealReturn < 0) {
    return baseSp * (1 - flexibilityPct);
  }
  return baseSp;
}

/**
 * 12.7 — Healthcare cost (independent inflation).
 * Parametric: healthcare_initial * (1 + healthcare_inflation_rate)^years
 */
export function healthcareCost(
  healthcareInitial: number,
  healthcareInflationRate: number,
  yearsSinceStart: number,
): number {
  return healthcareInitial * Math.pow(1 + healthcareInflationRate, yearsSinceStart);
}

/**
 * Compute total spending for a year.
 * Returns { effectiveBaseSpending, healthcareCostAmount, totalSpending }.
 *
 * Chain: base × J × phase-down × survivor-drop, then flexibility. The
 * survivor-drop (sheet AC column) scales base spending by (1 − pct) when the
 * caller reports survivor state — the engine passes 0 unless the household
 * is a Couple with one spouse past their plan-through year.
 */
export function computeYearSpending(
  baseInitial: number,
  healthcareInitial: number,
  inflationIndex: number,
  healthcareInflationRate: number,
  yearsSinceStart: number,
  phasedownYear: number | null,
  phasedownPct: number,
  survivorDropPct: number,
  year: number,
  flexibilityPct: number,
  priorYearRealReturn: number | null,
  maxPlanYear: number,
): { effectiveBaseSpending: number; healthcareCostAmount: number; totalSpending: number } {
  // Zero spending beyond planning horizon
  if (year > maxPlanYear) {
    return { effectiveBaseSpending: 0, healthcareCostAmount: 0, totalSpending: 0 };
  }

  const base = baseSpending(baseInitial, inflationIndex, phasedownYear, phasedownPct, year)
    * (1 - survivorDropPct);
  const effective = applySpendingFlexibility(base, flexibilityPct, priorYearRealReturn);
  const hc = healthcareCost(healthcareInitial, healthcareInflationRate, yearsSinceStart);

  return {
    effectiveBaseSpending: effective,
    healthcareCostAmount: hc,
    totalSpending: effective + hc,
  };
}
