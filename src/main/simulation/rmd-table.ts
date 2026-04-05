// IRS Uniform Lifetime Table (Publication 590-B, 2024 revision)
// Maps age → distribution period for RMD calculation

const UNIFORM_LIFETIME_TABLE: Record<number, number> = {
  72: 27.4,
  73: 26.5,
  74: 25.5,
  75: 24.6,
  76: 23.7,
  77: 22.9,
  78: 22.0,
  79: 21.1,
  80: 20.2,
  81: 19.4,
  82: 18.5,
  83: 17.7,
  84: 16.8,
  85: 16.0,
  86: 15.2,
  87: 14.4,
  88: 13.7,
  89: 12.9,
  90: 12.2,
  91: 11.5,
  92: 10.8,
  93: 10.1,
  94: 9.5,
  95: 8.9,
  96: 8.4,
  97: 7.8,
  98: 7.3,
  99: 6.8,
  100: 6.4,
  101: 6.0,
  102: 5.6,
  103: 5.2,
  104: 4.9,
  105: 4.6,
  106: 4.3,
  107: 4.1,
  108: 3.9,
  109: 3.7,
  110: 3.5,
  111: 3.4,
  112: 3.3,
  113: 3.1,
  114: 3.0,
  115: 2.9,
  116: 2.8,
  117: 2.7,
  118: 2.5,
  119: 2.3,
  120: 2.0,
};

/**
 * Returns the IRS distribution period for a given age.
 * Used for RMD calculation on tax-deferred accounts.
 * Ages below 72 return Infinity (no RMD required).
 * Ages above 120 use the 120 value (2.0).
 */
export function getDistributionPeriod(age: number): number {
  if (age < 72) return Infinity;
  if (age > 120) return UNIFORM_LIFETIME_TABLE[120];
  return UNIFORM_LIFETIME_TABLE[age];
}

/**
 * Returns the IRS-mandated RMD start age based on a person's birth year.
 * Implements SECURE Act 1.0 and SECURE 2.0 rules:
 *   - Born before 1951: start age 72 (SECURE 1.0)
 *   - Born 1951–1959:   start age 73 (SECURE 2.0)
 *   - Born 1960+:       start age 75 (SECURE 2.0)
 */
export function getIrsRmdStartAge(birthYear: number): number {
  if (birthYear >= 1960) return 75;
  if (birthYear >= 1951) return 73;
  return 72;
}

/**
 * Spreadsheet-matching RMD divisor using the linear approximation from the spreadsheet:
 *   MAX(52.7 - 0.365 × age, 2)
 * This diverges from the IRS Pub 590-B table at ages 74+, producing lower RMDs
 * at older ages (spreadsheet formula gives higher divisors than actual IRS table).
 * Used for simulation reconciliation with MonteCarlo.xlsx.
 */
export function getDistributionPeriodApprox(age: number): number {
  if (age < 72) return Infinity;
  return Math.max(52.7 - 0.365 * age, 2);
}
