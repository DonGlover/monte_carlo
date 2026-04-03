// IRS Publication 939, Table V — Expected Return Multiples for Single Life Annuities
// Maps age at annuity start → expected return in months
// Used when annuity_expected_return is null to calculate exclusion ratio

const TABLE_V: Record<number, number> = {
  55: 360,
  56: 348,
  57: 336,
  58: 324,
  59: 312,
  60: 300,
  61: 289,
  62: 278,
  63: 267,
  64: 256,
  65: 246,
  66: 236,
  67: 226,
  68: 216,
  69: 207,
  70: 198,
  71: 189,
  72: 181,
  73: 173,
  74: 165,
  75: 157,
  76: 149,
  77: 142,
  78: 135,
  79: 128,
  80: 121,
  81: 115,
  82: 109,
  83: 103,
  84: 97,
  85: 92,
  86: 87,
  87: 82,
  88: 78,
  89: 74,
  90: 70,
};

/**
 * Returns expected return in months from IRS Publication 939 Table V.
 * Used for non-qualified annuity exclusion ratio when expected_return is null.
 * For ages outside the table, clamps to the nearest boundary.
 */
export function getLifeExpectancyMonths(age: number): number {
  if (age <= 55) return TABLE_V[55];
  if (age >= 90) return TABLE_V[90];
  return TABLE_V[age] ?? TABLE_V[Math.round(age)];
}
