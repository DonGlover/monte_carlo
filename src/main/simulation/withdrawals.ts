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
  rmdProceeds: number;         // full RMD proceeds → reinvested into the taxable account
  depleted: boolean;
}

/**
 * 12.14 — Execute withdrawal sequencing for a year.
 *
 * Order: taxable → tax-deferred (with RMD floor) → Roth.
 * Within each group, sort_order ascending — drain each fully before next.
 *
 * @param rmdOverride  Total RMD for the year, precomputed by the caller on
 *   START-OF-YEAR (prior December 31) balances per IRS Pub 590-B. Production
 *   callers always pass this; when omitted, the RMD is computed from the
 *   current (post-return) balances instead, which is only appropriate for
 *   standalone use — the engine's trial loop passes the override so the tax
 *   base and the withdrawal floor agree on one figure.
 */
export function executeWithdrawals(
  accounts: AccountState[],
  portfolioGap: number,
  effectiveTaxRate: number,
  capitalGainsRate: number,
  personRmdStartAges: Map<number, number>,  // personId → rmd start age
  personAges: Map<number, number>,  // personId → age this year
  rmdOverride?: number,
): WithdrawalResult {
  let remainingGap = portfolioGap;
  let totalWithdrawn = 0;
  let taxableIncome = 0;
  let taxableGains = 0;
  let rmdProceeds = 0;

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

  // Total RMD: caller-provided override (start-of-year basis, IRS Pub 590-B)
  // when available; otherwise computed from current balances (standalone use).
  let totalRmd = rmdOverride ?? 0;
  if (rmdOverride === undefined) {
    for (const acct of taxDeferredAccts) {
      const age = personAges.get(acct.personId) ?? 0;
      const rmdStartAge = personRmdStartAges.get(acct.personId) ?? 73;
      if (age >= rmdStartAge) {
        totalRmd += accountRmd(acct.balance, age);
      }
    }
  }

  // TD target = RMD + gross-up for the remaining gap (ADDITIVE). The RMD
  // proceeds are reinvested in full into the taxable account (see below);
  // the net of any above-RMD withdrawal (after income tax) covers the
  // remaining spending gap.
  //
  // RMD TAX ACCOUNTING (verified against MonteCarlo.xlsx, Dec 2026): the RMD
  // is taxed exactly ONCE — via the guaranteed-income tax base (the engine
  // includes totalRmd in grossGuaranteedIncome; that tax is charged against
  // the cash reserve / portfolio gap). The full RMD proceeds therefore move
  // tax-deferred → taxable with NO further haircut: that is the only
  // wealth-conserving routing. (The spreadsheet instead lets RMD proceeds
  // leak entirely — its cached path loses exactly −RMD of wealth per RMD
  // year, verified 2033-2035 — and an earlier engine version compounded the
  // error with a (1 − rate) haircut on top of the AO tax. Both are wrong.)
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

  // The above-RMD net covers the spending gap (its tax is withheld here via
  // the gross-up). The RMD portion's tax was already charged via the AO
  // guaranteed-income base, so its proceeds are reinvested in full.
  const actualRmd = Math.min(actualTdWithdrawn, totalRmd);
  const aboveRmdWithdrawn = actualTdWithdrawn - actualRmd;
  const netAboveRmd = aboveRmdWithdrawn * (1 - effectiveTaxRate);

  if (remainingGap > 0) {
    remainingGap -= netAboveRmd;
    if (remainingGap < 0) remainingGap = 0;
  }

  // Full RMD proceeds are reinvested into the taxable account (not the cash
  // reserve) — wealth-conserving, since the RMD tax is paid via the AO base.
  rmdProceeds = actualRmd;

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
    rmdProceeds,
    depleted: remainingGap > 0,
  };
}
