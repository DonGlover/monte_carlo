// 12.11 Cash Reserve, 12.12 Per-Account Returns

import type { AccountState } from './types';

/**
 * 12.12 — Apply investment returns to all accounts for a year.
 * Pre-retirement: all accounts use pre_retirement_equity_alloc.
 * Post-retirement: per-account override or scenario default.
 */
export function applyReturns(
  accounts: AccountState[],
  equityReturn: number,
  bondReturn: number,
  defaultEquityAlloc: number,
  preRetirement: boolean,
  preRetirementEquityAlloc: number,
): { accounts: AccountState[]; blendedReturn: number } {
  let totalBalanceStart = 0;
  let weightedReturn = 0;

  const updated = accounts.map(a => {
    const copy = { ...a };
    if (copy.balance <= 0) return copy;

    const equityAlloc = preRetirement
      ? preRetirementEquityAlloc
      : (copy.equityAllocPct ?? defaultEquityAlloc);

    const accountReturn = equityAlloc * equityReturn + (1 - equityAlloc) * bondReturn;

    totalBalanceStart += copy.balance;
    weightedReturn += copy.balance * accountReturn;

    // Cost basis grows with returns for taxable accounts (unrealized gains)
    if (copy.accountType === 'taxable') {
      // Cost basis stays fixed — only balance changes
      copy.balance = copy.balance * (1 + accountReturn);
    } else {
      copy.balance = copy.balance * (1 + accountReturn);
    }

    return copy;
  });

  const blendedReturn = totalBalanceStart > 0 ? weightedReturn / totalBalanceStart : 0;

  return { accounts: updated, blendedReturn };
}

/**
 * 12.11 — Cash reserve logic for a single year.
 */
export function updateCashReserve(
  cashReserve: number,
  cashReserveRate: number,
  fixedIncome: number,
  totalSpending: number,
  taxesOnGuaranteedIncome: number,
  cashReserveEnabled: boolean,
): { cashReserve: number; portfolioGap: number } {
  if (!cashReserveEnabled) {
    const gap = Math.max(totalSpending + taxesOnGuaranteedIncome - fixedIncome, 0);
    return { cashReserve: 0, portfolioGap: gap };
  }

  const withReturn = cashReserve * (1 + cashReserveRate);
  const surplus = fixedIncome - totalSpending - taxesOnGuaranteedIncome;

  if (surplus >= 0) {
    return { cashReserve: withReturn + surplus, portfolioGap: 0 };
  }

  const deficit = Math.abs(surplus);
  const newReserve = Math.max(withReturn - deficit, 0);
  const gap = Math.max(deficit - withReturn, 0);

  return { cashReserve: newReserve, portfolioGap: gap };
}

/**
 * Total portfolio balance across all accounts.
 */
export function totalPortfolioBalance(accounts: AccountState[]): number {
  return accounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
}
