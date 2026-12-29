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
  opts?: {
    alivePersonIds?: number[];
    survivorId?: number | null;
    /** personId → birth year, used to derive the annuity start age for exclusion-ratio lookups */
    personBirthYears?: Map<number, number>;
  }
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

  // --- SS income with survivor logic ---
  // Benefits are computed for ALL SS streams, including those owned by
  // deceased persons: after the first death the household receives the HIGHER
  // of the survivor's own benefit and the deceased's benefit (not the sum of
  // both, and not the survivor's alone).
  const aliveIds = opts?.alivePersonIds;
  let survivorSsTotal = 0;
  let deceasedSsTotal = 0;
  for (const s of streams) {
    if (s.type !== 'ss') continue;
    if (year < s.startYear) continue;
    if (s.endYear !== null && year > s.endYear) continue;
    const tStart = s.startYear - currentYear;
    const startJ = inflationIndex[tStart] ?? 1;
    const currentJ = inflationIndex[t] ?? 1;
    const payment = ssBenefit(s.amount, currentJ, startJ, ssColaEffectiveness);
    const ownerAlive = s.personId == null || !aliveIds || aliveIds.includes(s.personId);
    if (ownerAlive) {
      survivorSsTotal += payment;
    } else {
      deceasedSsTotal += payment;
    }
  }

  if (opts?.survivorId) {
    // Exactly one person remains: household keeps the higher of the two benefits.
    const householdSs = Math.max(survivorSsTotal, deceasedSsTotal);
    totalFixedIncome += householdSs;
    ssIncome += householdSs * ssTaxableFraction;
  } else {
    // Before first death (or single-person household): sum all active SS benefits.
    totalFixedIncome += survivorSsTotal;
    ssIncome += survivorSsTotal * ssTaxableFraction;
  }

  // Process non-SS streams. Annuities and pensions with a survivor benefit
  // can continue for the surviving spouse using survivorPct after the owner
  // dies; all other streams stop with the owner.
  const updatedStreams = streams.map(s => {
    const copy = { ...s };
    if (year < s.startYear) return copy;
    if (s.endYear !== null && year > s.endYear) return copy;
    if (s.type === 'ss') return copy; // already handled

    const ownerAlive = s.personId == null || !opts?.alivePersonIds || opts.alivePersonIds.includes(s.personId);

    // Survivor continuation applies to annuities and pensions (the UI exposes
    // Survivor % for every stream type). A pension with survivorPct null/0
    // stops with the owner; the spreadsheet's pension formulas ignore its
    // survivor input entirely, so the engine is the more faithful reading.
    const supportsSurvivor = s.type === 'annuity' || s.type === 'pension';
    let benefitMultiplier = 1;
    if (!ownerAlive) {
      if (!supportsSurvivor || !opts?.survivorId) return copy;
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
        payment = pensionAnnuityBenefit(s.amount, currentJ, startJ, s.hasCola, s.colaEffectiveness) * benefitMultiplier;
        totalFixedIncome += payment;
        pensionIncome += payment * pensionTaxableFraction;
        break;
      case 'annuity': {
        payment = pensionAnnuityBenefit(s.amount, currentJ, startJ, s.hasCola, s.colaEffectiveness) * benefitMultiplier;
        totalFixedIncome += payment;
        if (s.annuityType === 'qualified') {
          annuityTaxablePortion += payment; // fully taxable
        } else if (s.annuityType === 'non_qualified') {
          // Derive the age at annuity start from the owner's birth year so the
          // IRS Pub 939 Table V expected-return multiple matches the real age.
          // Falls back to age 0 (table clamps to the age-55 multiple) when the
          // owner has no known birth date.
          let ageAtStart = 0;
          if (s.annuityExpectedReturn == null && s.personId != null) {
            const birthYear = opts?.personBirthYears?.get(s.personId);
            if (birthYear != null) {
              ageAtStart = s.startYear - birthYear;
            }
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
