// RSU / concentrated-stock proceeds → fixed yearly deposits into the taxable
// brokerage account. Mirrors the spreadsheet's Stock Schedule tab
// (MonteCarlo.xlsx) and feeds SimulationInput.rsuDepositsByYear, which the
// engine credits to the first taxable account as a fixed nominal contribution
// (step 2b in parametric-engine) — not inflation-adjusted, not part of fixed
// income.
//
// Vested lots — deposited in the lot's sale_year:
//   gross = shares × assumed_price
//   gain  = gross − shares × cost_basis_per_share
//   term  = explicit lot.term ('Long'/'Short') when set; otherwise derived —
//           long-term when held more than one year (sale_year − acquisition
//           year > 1), short otherwise. (The sheet's Term column is free text
//           with typos; the engine trusts explicit labels and derives the
//           rest. Held-period rules are IRS: > 12 months = long-term.)
//   Long:  a global loss pool — the SUM of the vested lots' loss_carryforward
//          (the sheet carries ONE "LT Capital Loss Carryforward" input, B57) —
//          is consumed in sort order against positive long-term gains; the
//          remainder is taxed at capital_gains_rate. Losses on a lot itself
//          are not recognized (they neither add to nor draw from the pool).
//   Short: no loss-pool offset; positive gains are taxed at the effective
//          income-tax rate. (The sheet uses the federal marginal rate here —
//          a documented divergence: the engine's flat tax model has no
//          separate short-term rate, and ordinary income everywhere else is
//          taxed at the same effective rate.)
//   deposit = gross − tax
//
// Unvested lots:
//   sell_on_vest → deposit shares × price × (1 − withholding) in the vest
//     calendar year (skipped when the vest year precedes currentYear — the
//     run starts there, so an earlier deposit could never be consumed).
//   hold past vest → deposit ROUND(shares × (1 − withholding)) × price in
//     the lot's sale_year (the sheet's "Planned Liquidation Year"); the
//     net shares carry a cost basis equal to price, so the sale is gain-free
//     and no capital-gains tax applies.
//
// Lots with missing sale_year (vested) or vest_date (sell-on-vest) are
// skipped — the deposit year cannot be placed.

/** Minimal row shape consumed from the stock_lots table. */
export interface RsuLotRow {
  lot_type: string;
  acquisition_date: string | null;
  vest_date: string | null;
  shares: number | null;
  cost_basis_per_share: number | null;
  assumed_price: number | null;
  sale_year: number | null;
  withholding_pct: number | null;
  sell_on_vest: number;
  loss_carryforward: number | null;
  term: string | null;
}

export interface RsuRates {
  /** Long-term capital-gains rate (decimal fraction, e.g. 0.15). */
  capitalGains: number;
  /** Ordinary-income rate applied to short-term gains (decimal fraction). */
  ordinary: number;
}

/** Extract the calendar year from an ISO-style date string; null if absent. */
function isoYear(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const m = /^(\d{4})\b/.exec(dateStr.trim());
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Compute per-year RSU deposits from stock-lot rows. Rows must be in
 * sort_order (the loss pool is consumed in that order, matching the sheet).
 */
export function computeRsuDepositsByYear(
  lots: RsuLotRow[],
  currentYear: number,
  rates: RsuRates,
): Record<number, number> {
  const deposits: Record<number, number> = {};
  const add = (year: number, amount: number) => {
    if (!(amount > 0)) return;
    deposits[year] = (deposits[year] ?? 0) + amount;
  };

  // ── Vested lots ──
  const vested = lots.filter(l => l.lot_type === 'vested');

  // Global long-term loss pool (sheet input B57, mapped onto the per-lot
  // loss_carryforward field: the pool is the sum across vested lots).
  let lossPool = 0;
  for (const l of vested) lossPool += l.loss_carryforward ?? 0;

  for (const l of vested) {
    if (l.sale_year == null) continue;
    const shares = l.shares ?? 0;
    const price = l.assumed_price ?? 0;
    const gross = shares * price;
    const gain = gross - shares * (l.cost_basis_per_share ?? 0);

    // Explicit label wins; otherwise derive from the holding period.
    let term = l.term;
    if (term !== 'Long' && term !== 'Short') {
      const acqYear = isoYear(l.acquisition_date);
      term = acqYear != null && l.sale_year - acqYear > 1 ? 'Long' : 'Short';
    }

    let tax = 0;
    if (term === 'Long') {
      const applied = Math.min(lossPool, Math.max(gain, 0));
      lossPool -= applied;
      tax = Math.max(gain - applied, 0) * rates.capitalGains;
    } else {
      tax = Math.max(gain, 0) * rates.ordinary;
    }
    add(l.sale_year, gross - tax);
  }

  // ── Unvested lots ──
  for (const l of lots) {
    if (l.lot_type !== 'unvested') continue;
    const shares = l.shares ?? 0;
    const price = l.assumed_price ?? 0;
    const wh = l.withholding_pct ?? 0;

    if (l.sell_on_vest) {
      const vestYear = isoYear(l.vest_date);
      if (vestYear == null || vestYear < currentYear) continue;
      add(vestYear, shares * price * (1 - wh));
    } else {
      // Hold past vest: net shares (withholding covers the tax bill) are
      // sold in sale_year at cost basis = price → gain-free.
      if (l.sale_year == null) continue;
      const netShares = Math.round(shares * (1 - wh));
      add(l.sale_year, netShares * price);
    }
  }

  return deposits;
}
