// Unit tests for the RSU / stock-lot → taxable-deposit conversion
// (src/main/simulation/rsu-deposits.ts).
//
// The primary fixture is the user's MonteCarlo.xlsx Stock Schedule data
// (Dec 2026 reconciliation): 5 vested lots + 6 unvested vest-schedule rows,
// price $220, liquidation 2028, LT loss carryforward $8,550, withholding 33%.
// The sheet's cached Single Run path shows RSU deposits of $3,685.00 (2027)
// and $140,119.925 (2028) — reproduced exactly when short-term gains are
// taxed at the sheet's federal rate (0.22). The engine instead uses the
// effective income-tax rate (0.16) for short-term gains, a documented
// divergence of +$327.075 on the 2028 deposit.

import { describe, it, expect } from 'vitest';
import { computeRsuDepositsByYear, type RsuLotRow } from '../src/main/simulation/rsu-deposits';

function vested(over: Partial<RsuLotRow>): RsuLotRow {
  return {
    lot_type: 'vested', acquisition_date: null, vest_date: null,
    shares: null, cost_basis_per_share: null, assumed_price: null,
    sale_year: null, withholding_pct: null, sell_on_vest: 0,
    loss_carryforward: null, term: null, ...over,
  };
}

function unvested(over: Partial<RsuLotRow>): RsuLotRow {
  return {
    lot_type: 'unvested', acquisition_date: null, vest_date: null,
    shares: null, cost_basis_per_share: null, assumed_price: null,
    sale_year: null, withholding_pct: null, sell_on_vest: 0,
    loss_carryforward: null, term: null, ...over,
  };
}

// ── MonteCarlo.xlsx Stock Schedule (user data) ────────────────────────────

const SHEET_VESTED: RsuLotRow[] = [
  // Lot 1: 31 @ 131.84 basis → gain 2,732.96 (Long, fully sheltered by pool)
  vested({ acquisition_date: '2023-10-16', shares: 31, cost_basis_per_share: 131.84, assumed_price: 220, sale_year: 2028, loss_carryforward: 8550, term: 'Long' }),
  // Lot 2: 94 @ 186.50 → gain 3,149 (Long, fully sheltered)
  vested({ acquisition_date: '2024-10-15', shares: 94, cost_basis_per_share: 186.5, assumed_price: 220, sale_year: 2028, term: 'Long' }),
  // Lot 3: 20 @ 225.34 → loss −106.80 (Short label; loss not recognized)
  vested({ acquisition_date: '2025-02-18', shares: 20, cost_basis_per_share: 225.34, assumed_price: 220, sale_year: 2028, term: 'Short' }),
  // Lot 4: 125 @ 180.59 → gain 4,926.25 (Short label per sheet)
  vested({ acquisition_date: '2025-04-15', shares: 125, cost_basis_per_share: 180.59, assumed_price: 220, sale_year: 2028, term: 'Short' }),
  // Lot 5: 125 @ 215.80 → gain 525 (Short label per sheet)
  vested({ acquisition_date: '2025-10-15', shares: 125, cost_basis_per_share: 215.8, assumed_price: 220, sale_year: 2028, term: 'Short' }),
];

const SHEET_UNVESTED: RsuLotRow[] = [
  // 2026 vests, hold past vest → net shares sold at liquidation year 2028
  unvested({ vest_date: '2026-04-15', shares: 181, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 0, sale_year: 2028 }),
  unvested({ vest_date: '2026-10-15', shares: 181, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 0, sale_year: 2028 }),
  // 2027-2028 vests, sell on vest → net cash deposited at vest year
  unvested({ vest_date: '2027-05-15', shares: 9, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 1 }),
  unvested({ vest_date: '2027-08-15', shares: 8, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 1 }),
  unvested({ vest_date: '2027-11-15', shares: 8, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 1 }),
  unvested({ vest_date: '2028-02-15', shares: 8, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 1 }),
];

const SHEET_LOTS = [...SHEET_VESTED, ...SHEET_UNVESTED];

describe('computeRsuDepositsByYear — MonteCarlo.xlsx reconciliation', () => {
  it('reproduces the sheet exactly at the sheet\'s federal short-term rate (0.22)', () => {
    const deposits = computeRsuDepositsByYear(SHEET_LOTS, 2026, {
      capitalGains: 0.15, ordinary: 0.22,
    });

    // 2027: sell-on-vest net cash 1,326.60 + 1,179.20 + 1,179.20 = 3,685.00
    expect(deposits[2027]).toBeCloseTo(3685.00, 1);

    // 2028: vested nets (85,700.725: lots 1-3 untaxed, lot 4 −1,083.775,
    // lot 5 −115.50) + hold-past-vest 2 × ROUND(181×0.67)×220 = 53,240
    // + sell-on-vest 1,179.20 = 140,119.925 — matches the sheet's Single
    // Run RSU column exactly (N16 138,940.725 + 1,179.20).
    expect(deposits[2028]).toBeCloseTo(140119.925, 1);

    // No other deposit years.
    expect(Object.keys(deposits).map(Number).sort()).toEqual([2027, 2028]);
  });

  it('documents the engine divergence: short-term at the effective rate (0.16)', () => {
    const deposits = computeRsuDepositsByYear(SHEET_LOTS, 2026, {
      capitalGains: 0.15, ordinary: 0.16,
    });

    // Lot 4 tax 788.20 (vs 1,083.775), lot 5 tax 84 (vs 115.50): the 2028
    // deposit is higher by exactly (1,199.275 − 872.20) = 327.075.
    expect(deposits[2028]).toBeCloseTo(140447.00, 1);
    expect(deposits[2028]! - 140119.925).toBeCloseTo(327.075, 1);
    expect(deposits[2027]).toBeCloseTo(3685.00, 1); // unaffected
  });
});

describe('computeRsuDepositsByYear — term handling', () => {
  it('derives Long when held more than a year, Short otherwise', () => {
    const lots = [
      // acq 2020, sale 2028 → holding 8 years → Long → CGS rate (0.15)
      vested({ acquisition_date: '2020-01-01', shares: 100, cost_basis_per_share: 100, assumed_price: 200, sale_year: 2028 }),
      // acq 2027, sale 2028 → 1 year, not > 1 → Short → ordinary rate (0.20)
      vested({ acquisition_date: '2027-06-01', shares: 100, cost_basis_per_share: 100, assumed_price: 200, sale_year: 2028 }),
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.20 });

    // Both gross 20,000 with gain 10,000: Long taxed 1,500, Short 2,000.
    expect(deposits[2028]).toBeCloseTo(20000 - 1500 + 20000 - 2000, 6);
  });

  it('honors an explicit label over the derived term', () => {
    // acq 2020 → would derive Long, but the label says Short.
    const lots = [
      vested({ acquisition_date: '2020-01-01', shares: 100, cost_basis_per_share: 100, assumed_price: 200, sale_year: 2028, term: 'Short' }),
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.20 });
    expect(deposits[2028]).toBeCloseTo(20000 - 2000, 6);
  });
});

describe('computeRsuDepositsByYear — loss pool', () => {
  it('consumes the pool in sort order against positive long-term gains only', () => {
    const lots = [
      // Pool 3,000 lives on the first lot (SUM across vested lots).
      vested({ shares: 100, cost_basis_per_share: 100, assumed_price: 120, sale_year: 2028, loss_carryforward: 3000, term: 'Long' }), // gain 2,000
      vested({ shares: 100, cost_basis_per_share: 100, assumed_price: 150, sale_year: 2028, term: 'Long' }), // gain 5,000
      vested({ shares: 100, cost_basis_per_share: 100, assumed_price: 150, sale_year: 2028, term: 'Short' }), // gain 5,000, NOT offset
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.20 });

    // Lot 1: gain 2,000 fully sheltered → net 12,000; pool drops to 1,000.
    // Lot 2: taxable 5,000 − 1,000 = 4,000 × 0.15 = 600 → net 14,400.
    // Lot 3: no offset → 5,000 × 0.20 = 1,000 → net 14,000.
    expect(deposits[2028]).toBeCloseTo(12000 + 14400 + 14000, 6);
  });

  it('does not recognize a lot-level loss (it neither adds to nor draws the pool)', () => {
    const lots = [
      vested({ shares: 100, cost_basis_per_share: 200, assumed_price: 150, sale_year: 2028, term: 'Long' }), // loss −5,000
      vested({ shares: 100, cost_basis_per_share: 100, assumed_price: 150, sale_year: 2028, loss_carryforward: 1000, term: 'Long' }), // gain 5,000
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.20 });

    // Lot 1: loss → no tax, net = gross 15,000. Pool stays 1,000 →
    // lot 2 taxable 4,000 × 0.15 = 600 → net 14,400.
    expect(deposits[2028]).toBeCloseTo(15000 + 14400, 6);
  });
});

describe('computeRsuDepositsByYear — edge cases', () => {
  it('skips vest years before currentYear (the run starts there)', () => {
    const lots = [
      unvested({ vest_date: '2025-05-15', shares: 100, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 1 }),
      unvested({ vest_date: '2026-05-15', shares: 100, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 1 }),
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.16 });
    expect(deposits[2025]).toBeUndefined();
    expect(deposits[2026]).toBeCloseTo(100 * 220 * 0.67, 6);
  });

  it('skips lots whose deposit year cannot be placed', () => {
    const lots = [
      vested({ shares: 100, assumed_price: 220, sale_year: null }),                       // no sale year
      unvested({ vest_date: null, shares: 100, assumed_price: 220, sell_on_vest: 1 }),     // no vest date
      unvested({ vest_date: '2027-05-15', shares: 100, assumed_price: 220, sell_on_vest: 0, sale_year: null }), // hold, no sale year
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.16 });
    expect(Object.keys(deposits)).toHaveLength(0);
  });

  it('returns an empty map for no lots', () => {
    expect(computeRsuDepositsByYear([], 2026, { capitalGains: 0.15, ordinary: 0.16 })).toEqual({});
  });

  it('rounds hold-past-vest shares to whole shares (withholding covers tax)', () => {
    // 181 × 0.67 = 121.27 → 121 shares × 220 = 26,620 (sheet hack-lot behavior)
    const lots = [
      unvested({ vest_date: '2026-04-15', shares: 181, assumed_price: 220, withholding_pct: 0.33, sell_on_vest: 0, sale_year: 2028 }),
    ];
    const deposits = computeRsuDepositsByYear(lots, 2026, { capitalGains: 0.15, ordinary: 0.16 });
    expect(deposits[2028]).toBeCloseTo(121 * 220, 6);
  });
});
