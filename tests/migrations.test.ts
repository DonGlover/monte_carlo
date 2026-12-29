// Migration runner tests: the upgrade path for existing databases (003 term
// column, 004 historical-series refresh) and the fresh-database path.

import { describe, it, expect, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { setDb, closeDb } from '../src/main/database/connection';
import { runMigrations } from '../src/main/database/migrations/runner';

afterEach(() => {
  closeDb();
});

describe('runMigrations', () => {
  it('creates the full schema on a fresh database, including the Damodaran series', () => {
    const db = new Database(':memory:');
    setDb(db);

    runMigrations();

    // stock_lots has the term column (003).
    const cols = db.prepare('PRAGMA table_info(stock_lots)').all() as Array<{ name: string }>;
    expect(cols.map(c => c.name)).toContain('term');

    // historical_data is populated by 004 — 97 rows, 1928-2024, sheet vintage.
    const count = (db.prepare('SELECT COUNT(*) AS n FROM historical_data').get() as { n: number }).n;
    expect(count).toBe(97);
    const y2024 = db.prepare('SELECT * FROM historical_data WHERE year = 2024').get() as {
      equity_return: number; bond_return: number; cpi: number;
    };
    expect(y2024.equity_return).toBe(0.2488);
    expect(y2024.bond_return).toBe(-0.0172);
    expect(y2024.cpi).toBe(0.029);

    // Migrations are recorded and idempotent.
    const ran = (db.prepare('SELECT COUNT(*) AS n FROM _migrations').get() as { n: number }).n;
    expect(ran).toBe(4);
    runMigrations(); // second pass must not duplicate or fail
    const count2 = (db.prepare('SELECT COUNT(*) AS n FROM historical_data').get() as { n: number }).n;
    expect(count2).toBe(97);
  });

  it('upgrades an old-vintage database: adds term, refreshes historical rows', () => {
    const db = new Database(':memory:');

    // Simulate a pre-003 database: stock_lots WITHOUT term, historical_data
    // carrying the old seed's values (e.g. 2024 equity 0.2502 / bond 0.0088).
    db.exec(`
      CREATE TABLE stock_lots (
        id                    INTEGER PRIMARY KEY AUTOINCREMENT,
        scenario_id           INTEGER NOT NULL,
        lot_type              TEXT NOT NULL,
        acquisition_date      TEXT,
        vest_date             TEXT,
        shares                REAL,
        cost_basis_per_share  REAL,
        assumed_price         REAL,
        sale_year             INTEGER,
        withholding_pct       REAL,
        sell_on_vest          INTEGER DEFAULT 0,
        loss_carryforward     REAL,
        sort_order            INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO stock_lots (scenario_id, lot_type, shares, sale_year)
        VALUES (1, 'vested', 100, 2028);
      CREATE TABLE historical_data (
        year          INTEGER PRIMARY KEY,
        equity_return REAL,
        bond_return   REAL,
        cpi           REAL
      );
      INSERT INTO historical_data VALUES (1928, 0.4381, 0.0084, -0.0116);
      INSERT INTO historical_data VALUES (2024, 0.2502, 0.0088, 0.0290);
    `);
    setDb(db);

    runMigrations();

    // 003: term column added; the existing lot survives with term = NULL
    // (derive at simulation time).
    const lot = db.prepare('SELECT * FROM stock_lots WHERE id = 1').get() as Record<string, unknown>;
    expect(lot.shares).toBe(100);
    expect(lot.sale_year).toBe(2028);
    expect(lot.term).toBeNull();

    // 004: stale rows replaced by the sheet vintage (2024 equity 0.2488,
    // bond −0.0172), full 97-year series present.
    const y2024 = db.prepare('SELECT * FROM historical_data WHERE year = 2024').get() as {
      equity_return: number; bond_return: number;
    };
    expect(y2024.equity_return).toBe(0.2488);
    expect(y2024.bond_return).toBe(-0.0172);
    const count = (db.prepare('SELECT COUNT(*) AS n FROM historical_data').get() as { n: number }).n;
    expect(count).toBe(97);
  });
});
