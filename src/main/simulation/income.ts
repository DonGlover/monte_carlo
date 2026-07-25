// 12.2 SS COLA, 12.3 Pension/Annuity COLA, 12.4 Non-Qualified Exclusion Ratio

import { getLifeExpectancyMonths } from './irs-annuity-table';
import type { IncomeStreamState } from './types';

/**
 * 12.2 — SS benefit with COLA effectiveness dampening.
 * Exponent on cumulative ratio, NOT multiplier on annual rate.
 */
export function ssBenefit(
  baseAmount: number,
  inflationIndex: number,      // J[t]
  startInflationIndex: number,  // J[t_start]
  colaEffectiveness: number,
): number {
  const ratio = inflationIndex / startInflationIndex;
  return baseAmount * Math.pow(ratio, colaEffectiveness);
}

/**
 * 12.3 — Pension/annuity benefit with optional COLA.
 * Has COLA = full inflation tracking (effectiveness 1.0 unless overridden).
 * No COLA = flat nominal amount.
 */
export function pensionAnnuityBenefit(
  baseAmount: number,
  inflationIndex: number,
  startInflationIndex: number,
  hasCola: boolean,
  colaEffectiveness: number,
): number {
  if (!hasCola) return baseAmount;
  const ratio = inflationIndex / startInflationIndex;
  return baseAmount * Math.pow(ratio, colaEffectiveness);
}

/**
 * 12.4 — Non-qualified annuity exclusion ratio calculation.
 * Returns { taxablePortion, taxFreePortion, newBasisRecovered }.
 */
export function nonQualifiedExclusion(
  annualPayment: number,
  costBasis: number,
  expectedReturn: number | null,
  basisRecovered: number,
  ageAtStart: number,
): { taxablePortion: number; taxFreePortion: number; newBasisRecovered: number } {
  // Calculate expected return if not provided
  const expReturn = expectedReturn ?? (annualPayment * getLifeExpectancyMonths(ageAtStart) / 12);

  // If basis fully recovered, 100% taxable
  if (basisRecovered >= costBasis) {
    return { taxablePortion: annualPayment, taxFreePortion: 0, newBasisRecovered: basisRecovered };
  }

  const exclusionRatio = costBasis / expReturn;
  const taxFree = annualPayment * exclusionRatio;
  const newRecovered = basisRecovered + taxFree;

  // Clamp if we'd exceed cost basis
  if (newRecovered > costBasis) {
    const actualTaxFree = costBasis - basisRecovered;
    return {
      taxablePortion: annualPayment - actualTaxFree,
      taxFreePortion: actualTaxFree,
      newBasisRecovered: costBasis,
    };
  }

  return {
    taxablePortion: annualPayment - taxFree,
    taxFreePortion: taxFree,
    newBasisRecovered: newRecovered,
  };
}

/**
 * Compute all income for a given year.
 * Returns total fixed income, taxable income breakdown, and updated stream states.
 */
export function computeYearIncome(
  streams: IncomeStreamState[],
  year: number,
  currentYear: number,
  inflationIndex: number[],
  ssColaEffectiveness: number,
  ssTaxableFraction: number,
  pensionTaxableFraction: number,
  opts?: { alivePersonIds?: number[]; survivorId?: number | null }
): {
  totalFixedIncome: number;
  ssIncome: number;
  pensionIncome: number;
  annuityTaxablePortion: number;
  otherIncome: number;
  updatedStreams: IncomeStreamState[];
} {
  const t = year - currentYear;
  let totalFixedIncome = 0;
  let ssIncome = 0;
  let pensionIncome = 0;
  let annuityTaxablePortion = 0;
  let otherIncome = 0;

  // --- Survivor SS logic ---
  let ssStreams: IncomeStreamState[] = streams.filter(s => s.type === 'ss');
  let nonSsStreams: IncomeStreamState[] = streams.filter(s => s.type !== 'ss');

  // Only consider streams for alive persons
  if (opts?.alivePersonIds) {
    ssStreams = ssStreams.filter(s => s.personId == null || opts.alivePersonIds!.includes(s.personId));
    nonSsStreams = nonSsStreams.filter(s => s.personId == null || opts.alivePersonIds!.includes(s.personId));
  }

  // For couple: after first death, only highest SS benefit continues

  let ssPayments: number[] = [];
  ssStreams.forEach(s => {
    if (year < s.startYear) return;
    if (s.endYear !== null && year > s.endYear) return;
    const tStart = s.startYear - currentYear;
    const startJ = inflationIndex[tStart] ?? 1;
    const currentJ = inflationIndex[t] ?? 1;
    const payment = ssBenefit(s.amount, currentJ, startJ, ssColaEffectiveness);
    ssPayments.push(payment);
  });

  if (opts?.survivorId && ssPayments.length > 1) {
    // Only survivor gets highest SS benefit
    const maxPayment = Math.max(...ssPayments);
    totalFixedIncome += maxPayment;
    ssIncome += maxPayment * ssTaxableFraction;
  } else {
    // Before first death, sum all active SS
    for (const payment of ssPayments) {
      totalFixedIncome += payment;
      ssIncome += payment * ssTaxableFraction;
    }
  }

  // Process non-SS streams. Annuities can continue for the surviving spouse
  // using survivorPct after the owner dies.
  const updatedStreams = streams.map(s => {
    const copy = { ...s };
    if (year < s.startYear) return copy;
    if (s.endYear !== null && year > s.endYear) return copy;
    if (s.type === 'ss') return copy; // already handled

    const ownerAlive = s.personId == null || !opts?.alivePersonIds || opts.alivePersonIds.includes(s.personId);

    // Non-annuity streams stop when the owner is no longer alive.
    if (s.type !== 'annuity' && !ownerAlive) return copy;

    // For annuities, apply survivor continuation if owner is deceased and there is a survivor.
    let benefitMultiplier = 1;
    if (s.type === 'annuity' && !ownerAlive) {
      if (!opts?.survivorId) return copy;
      const pct = s.survivorPct ?? 0;
      benefitMultiplier = Math.max(0, Math.min(1, pct));
      if (benefitMultiplier === 0) return copy;
    }

    const tStart = s.startYear - currentYear;
    const startJ = inflationIndex[tStart] ?? 1;
    const currentJ = inflationIndex[t] ?? 1;
    let payment: number;

    switch (s.type) {
      case 'pension':
        payment = pensionAnnuityBenefit(s.amount, currentJ, startJ, s.hasCola, s.colaEffectiveness);
        totalFixedIncome += payment;
        pensionIncome += payment * pensionTaxableFraction;
        break;
      case 'annuity': {
        payment = pensionAnnuityBenefit(s.amount, currentJ, startJ, s.hasCola, s.colaEffectiveness) * benefitMultiplier;
        totalFixedIncome += payment;
        if (s.annuityType === 'qualified') {
          annuityTaxablePortion += payment; // fully taxable
        } else if (s.annuityType === 'non_qualified') {
          let ageAtStart = 0;
          if (s.annuityExpectedReturn == null && s.personId != null) {
            // Find person birth year
            // (Omitted: see original for details)
          }
          const exclusion = nonQualifiedExclusion(
            payment,
            s.annuityCostBasis ?? 0,
            s.annuityExpectedReturn,
            s.basisRecovered,
            ageAtStart,
          );
          annuityTaxablePortion += exclusion.taxablePortion;
          copy.basisRecovered = exclusion.newBasisRecovered;
        }
        break;
      }
      case 'other':
        payment = pensionAnnuityBenefit(s.amount, currentJ, startJ, s.hasCola, s.colaEffectiveness);
        totalFixedIncome += payment;
        otherIncome += payment; // fully taxable
        break;
    }
    return copy;
  });

  return { totalFixedIncome, ssIncome, pensionIncome, annuityTaxablePortion, otherIncome, updatedStreams };
}
