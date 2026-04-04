// 12.15 Pre-Retirement Contribution Routing

import type { AccountState, PersonInput } from './types';

/**
 * Apply pre-retirement contributions for a single person in a given year.
 * Contributions stop at retirement_year.
 * Returns updated account states with contributions added.
 */
export function applyContributions(
  person: PersonInput,
  accounts: AccountState[],
  year: number,
  currentYear: number,
): AccountState[] {
  // No contributions at or after retirement
  if (year >= person.retirementYear) return accounts;

  const yearsSinceStart = year - currentYear;

  // Use glide-path salary if configured and active
  let salary: number;
  if (person.glidePathYear !== null && person.glidePathAmount !== null && year >= person.glidePathYear) {
    salary = person.glidePathAmount;
  } else {
    // Apply raises from the start year
    salary = person.grossSalary * Math.pow(1 + person.annualRaisePct, Math.max(0, yearsSinceStart));
  }

  const result = accounts.map(a => ({ ...a }));

  // ── 401k contributions ──
  const effectiveContribPct = person.contrib401kPct * Math.pow(1 + person.autoEscalationRate, Math.max(0, yearsSinceStart));
  const employeeContrib = salary * effectiveContribPct;
  const employerMatchable = Math.min(employeeContrib, salary * person.contribEmployerMatchCap);
  const employerContrib = employerMatchable * person.contribEmployerMatchPct;
  const total401k = employeeContrib + employerContrib;

  // Route to target account or first matching 401k
  if (total401k > 0) {
    const target = person.contribTargetAccountId
      ? result.find(a => a.id === person.contribTargetAccountId)
      : result.find(a => a.personId === person.id && a.accountType === '401k');
    if (target) {
      target.balance += total401k;
    }
  }

  // ── IRA contributions ──
  if (person.contribIra > 0) {
    const iraAcct = result.find(a => a.personId === person.id && a.accountType === 'ira');
    if (iraAcct) iraAcct.balance += person.contribIra;
  }

  // ── Roth IRA contributions ──
  if (person.contribRothIra > 0) {
    const rothAcct = result.find(a => a.personId === person.id && a.accountType === 'roth_ira');
    if (rothAcct) rothAcct.balance += person.contribRothIra;
  }

  // ── Taxable brokerage contributions ──
  if (person.contribTaxable > 0) {
    const taxableAccts = result.filter(a => a.personId === person.id && a.accountType === 'taxable');
    if (taxableAccts.length === 1) {
      taxableAccts[0].balance += person.contribTaxable;
      taxableAccts[0].costBasis += person.contribTaxable; // new money = full cost basis
    } else if (taxableAccts.length > 1) {
      // Split evenly
      const perAcct = person.contribTaxable / taxableAccts.length;
      for (const a of taxableAccts) {
        a.balance += perAcct;
        a.costBasis += perAcct;
      }
    }
  }

  return result;
}
