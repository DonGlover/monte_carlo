// 12.9 RMD, 12.10 Tax Gross-Up, 12.14 Withdrawal Sequencing

import { getDistributionPeriod } from './rmd-table';
import type { AccountState } from './types';

/**
 * 12.9 — Calculate RMD for a single tax-deferred account.
 * Uses the IRS Pub 590-B Uniform Lifetime Table.
 */
export function accountRmd(balance: number, age: number): number {
  const period = getDistributionPeriod(age);
  if (!isFinite(period)) return 0;
  return balance / period;
}

/**
 * 12.10 — Gross up a tax-deferred withdrawal to cover its own tax.
 */
export function grossUpTaxDeferred(netNeeded: number, effectiveTaxRate: number): number {
  return netNeeded / (1 - effectiveTaxRate);
}

/** Result of a withdrawal round */
export interface WithdrawalResult {
  accounts: AccountState[];
  totalWithdrawn: number;
  taxableIncome: number;       // ordinary income from tax-deferred withdrawals
  taxableGains: number;        // capital gains from taxable account withdrawals
  afterTaxRmd: number;         // after-tax RMD proceeds → reinvested into taxable account
  depleted: boolean;
}

/**
 * 12.14 — Execute withdrawal sequencing for a year.
 *
 * Order: taxable → tax-deferred (with RMD floor) → Roth.
 * Within each group, sort_order ascending — drain each fully before next.
 */
export function executeWithdrawals(
  accounts: AccountState[],
  portfolioGap: number,
  effectiveTaxRate: number,
  capitalGainsRate: number,
  personRmdStartAges: Map<number, number>,  // personId → rmd start age
  personAges: Map<number, number>,  // personId → age this year
): WithdrawalResult {
  let remainingGap = portfolioGap;
  let totalWithdrawn = 0;
  let taxableIncome = 0;
  let taxableGains = 0;
  let afterTaxRmd = 0;

  // Deep copy accounts so we can mutate balances
  const accts = accounts.map(a => ({ ...a }));

  // ── Step 1: Taxable accounts (sort_order ascending) ──
  const taxableAccts = accts
    .filter(a => a.accountType === 'taxable')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const acct of taxableAccts) {
    if (remainingGap <= 0) break;
    if (acct.balance <= 0) continue;

    // Spreadsheet treats 100% of every taxable withdrawal as a capital gain (no cost basis
    // tracking). gross = remainingGap / (1 - cap_gains_rate).
    const grossNeeded = remainingGap / (1 - capitalGainsRate);
    const withdrawal = Math.min(acct.balance, grossNeeded);

    const taxOnGains = withdrawal * capitalGainsRate;
    acct.balance -= withdrawal;

    const netProceeds = withdrawal - taxOnGains;
    remainingGap -= netProceeds;
    totalWithdrawn += withdrawal;
    taxableGains += withdrawal; // 100% of withdrawal is gains per spreadsheet
  }

  // ── Step 2: Tax-deferred accounts (401k + IRA, with RMD floor) ──
  const taxDeferredAccts = accts
    .filter(a => a.accountType === '401k' || a.accountType === 'ira')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  // Calculate total RMD across all tax-deferred accounts
  let totalRmd = 0;
  for (const acct of taxDeferredAccts) {
    const age = personAges.get(acct.personId) ?? 0;
    const rmdStartAge = personRmdStartAges.get(acct.personId) ?? 73;
    if (age >= rmdStartAge) {
      totalRmd += accountRmd(acct.balance, age);
    }
  }

  // Per spreadsheet: TD target = RMD + gross-up for remaining gap (ADDITIVE).
  // The RMD withdrawal itself does NOT go to a cash reserve — it simply leaves
  // the portfolio. The net of any above-RMD withdrawal (after income tax)
  // covers the remaining spending gap.
  //
  // NOTE (review Dec 2026): RMDs may be taxed TWICE under the current design —
  // once via the AO guaranteed-income tax base (the engine includes totalRmd in
  // grossGuaranteedIncome, and that tax is charged against the cash reserve),
  // and again via the (1 - effectiveTaxRate) haircut applied to the reinvested
  // RMD proceeds below. This behavior matches the deterministic audit baseline,
  // so it is preserved here; verify against MonteCarlo.xlsx and, if the
  // spreadsheet taxes RMDs only once, remove ONE of the two mechanisms (and
  // regenerate the audit baseline in the same change).
  const grossNeededFromTD = remainingGap > 0
    ? grossUpTaxDeferred(remainingGap, effectiveTaxRate)
    : 0;
  const tdWithdrawalTarget = totalRmd + grossNeededFromTD;

  let tdRemaining = tdWithdrawalTarget;
  for (const acct of taxDeferredAccts) {
    if (tdRemaining <= 0) break;
    if (acct.balance <= 0) continue;

    const withdrawal = Math.min(acct.balance, tdRemaining);
    acct.balance -= withdrawal;
    tdRemaining -= withdrawal;
    totalWithdrawn += withdrawal;
    taxableIncome += withdrawal;
  }

  const actualTdWithdrawn = tdWithdrawalTarget - Math.max(tdRemaining, 0);

  // The above-RMD net covers the spending gap. RMD itself leaves the portfolio with no
  // further routing (its tax was already baked into the portfolio gap via AO).
  const actualRmd = Math.min(actualTdWithdrawn, totalRmd);
  const aboveRmdWithdrawn = actualTdWithdrawn - actualRmd;
  const netAboveRmd = aboveRmdWithdrawn * (1 - effectiveTaxRate);

  if (remainingGap > 0) {
    remainingGap -= netAboveRmd;
    if (remainingGap < 0) remainingGap = 0;
  }

  // After-tax RMD proceeds are reinvested into the taxable account (not cash reserve).
  // The spreadsheet's AS (cash bucket) formula excludes RMDs from AB, confirming the
  // proceeds flow to taxable reinvestment rather than the cash bucket.
  // (See NOTE above — this haircut may double-count RMD tax already charged via AO.)
  afterTaxRmd = actualRmd * (1 - effectiveTaxRate);

  // ── Step 3: Roth accounts ──
  const rothAccts = accts
    .filter(a => a.accountType === 'roth_401k' || a.accountType === 'roth_ira')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const acct of rothAccts) {
    if (remainingGap <= 0) break;
    if (acct.balance <= 0) continue;

    const withdrawal = Math.min(acct.balance, remainingGap);
    acct.balance -= withdrawal;
    remainingGap -= withdrawal;
    totalWithdrawn += withdrawal;
    // Roth: no tax
  }

  return {
    accounts: accts,
    totalWithdrawn,
    taxableIncome,
    taxableGains,
    afterTaxRmd,
    depleted: remainingGap > 0,
  };
}
