/**
 * Phase 2 Integration Tests
 * 
 * Tests all IPC handler CRUD operations against a real SQLite database (in-memory).
 * Covers the Phase 2 verification criteria from the implementation plan:
 *   - Create scenario → fill all person fields → data persists
 *   - Add multiple accounts, reorder them → order persists
 *   - Add income streams of each type, verify fields
 *   - Budget tab: add items, verify 3-tier amounts independently
 *   - Stocks tab: add vested + unvested lots
 *   - Scenario duplicate deep-clones all child records
 *   - Scenario delete cascades
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setupTestDb, teardownTestDb, createTestScenario } from './test-helpers';
import { invokeHandler, clearHandlers } from './__mocks__/electron';
import Database from 'better-sqlite3';

// Register handlers (they call ipcMain.handle which is our mock)
import { registerScenarioHandlers } from '../src/main/ipc/scenario-handlers';
import { registerPersonHandlers } from '../src/main/ipc/person-handlers';
import { registerAccountHandlers } from '../src/main/ipc/account-handlers';
import { registerIncomeStreamHandlers } from '../src/main/ipc/income-stream-handlers';
import { registerBudgetItemHandlers } from '../src/main/ipc/budget-item-handlers';
import { registerStockLotHandlers } from '../src/main/ipc/stock-lot-handlers';

let db: Database.Database;

beforeEach(() => {
  db = setupTestDb();
  clearHandlers();
  registerScenarioHandlers();
  registerPersonHandlers();
  registerAccountHandlers();
  registerIncomeStreamHandlers();
  registerBudgetItemHandlers();
  registerStockLotHandlers();
});

afterEach(() => {
  teardownTestDb();
});

// ---------------------------------------------------------------------------
// Scenario CRUD
// ---------------------------------------------------------------------------
describe('Scenario handlers', () => {
  it('should create a scenario with defaults and list it', () => {
    const id = invokeHandler('scenario:create', 'My Plan');
    expect(id).toBeGreaterThan(0);

    const list = invokeHandler('scenario:list');
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('My Plan');
    expect(list[0].household_type).toBe('Single');
  });

  it('should get scenario with all child records', () => {
    const id = invokeHandler('scenario:create', 'Full Test');
    const full = invokeHandler('scenario:get', id);
    expect(full).not.toBeNull();
    expect(full.persons).toHaveLength(1); // default person slot 1
    expect(full.accounts).toHaveLength(0);
    expect(full.incomeStreams).toHaveLength(0);
    expect(full.budgetItems).toHaveLength(0);
    expect(full.stockLots).toHaveLength(0);
  });

  it('should update scenario fields', () => {
    const id = invokeHandler('scenario:create', 'Editable');
    invokeHandler('scenario:update', id, { household_type: 'Couple', active_budget_tier: 'fallback' });

    const updated = invokeHandler('scenario:get', id);
    expect(updated.household_type).toBe('Couple');
    expect(updated.active_budget_tier).toBe('fallback');
  });

  it('should delete scenario and cascade child records', () => {
    const id = invokeHandler('scenario:create', 'Delete Me');
    const full = invokeHandler('scenario:get', id);
    const personId = full.persons[0].id;

    // Add child records
    invokeHandler('account:upsert', { person_id: personId, scenario_id: id, account_type: '401k' });
    invokeHandler('budget_item:upsert', { scenario_id: id, category: 'essentials' });

    invokeHandler('scenario:delete', id);

    expect(invokeHandler('scenario:get', id)).toBeNull();
    expect(db.prepare('SELECT COUNT(*) as c FROM persons WHERE scenario_id = ?').get(id)).toEqual({ c: 0 });
    expect(db.prepare('SELECT COUNT(*) as c FROM accounts WHERE scenario_id = ?').get(id)).toEqual({ c: 0 });
    expect(db.prepare('SELECT COUNT(*) as c FROM budget_items WHERE scenario_id = ?').get(id)).toEqual({ c: 0 });
  });

  it('should duplicate scenario with all child records but not runs', () => {
    const id = invokeHandler('scenario:create', 'Original');
    const full = invokeHandler('scenario:get', id);
    const personId = full.persons[0].id;

    // Add child data
    invokeHandler('person:upsert', { scenario_id: id, slot: 1, gross_salary: 100000 });
    invokeHandler('account:upsert', { person_id: personId, scenario_id: id, account_type: '401k', balance: 50000 });
    invokeHandler('budget_item:upsert', { scenario_id: id, category: 'essentials' });
    invokeHandler('income_stream:upsert', { scenario_id: id, person_id: personId, type: 'social_security' });
    invokeHandler('stock_lot:upsert', { scenario_id: id, lot_type: 'vested', shares: 100, term: 'Long' });

    // Add a fake simulation run (should NOT be copied)
    db.prepare(`INSERT INTO simulation_runs (scenario_id, ran_at, engine, trial_count, success_rate)
                VALUES (?, ?, 'parametric', 100, 0.95)`).run(id, new Date().toISOString());

    const newId = invokeHandler('scenario:duplicate', id);
    const dup = invokeHandler('scenario:get', newId);

    expect(dup.name).toBe('Original (copy)');
    expect(dup.persons).toHaveLength(1);
    expect(dup.accounts).toHaveLength(1);
    expect(dup.accounts[0].balance).toBe(50000);
    expect(dup.budgetItems).toHaveLength(1);
    expect(dup.incomeStreams).toHaveLength(1);
    expect(dup.stockLots).toHaveLength(1);
    expect(dup.stockLots[0].term).toBe('Long');

    // Runs should NOT be copied
    const runs = db.prepare('SELECT COUNT(*) as c FROM simulation_runs WHERE scenario_id = ?').get(newId) as { c: number };
    expect(runs.c).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Person CRUD
// ---------------------------------------------------------------------------
describe('Person handlers', () => {
  it('should upsert person fields and persist them', () => {
    const { scenarioId } = createTestScenario(db);
    const personId = invokeHandler('person:upsert', {
      scenario_id: scenarioId,
      slot: 1,
      birth_date: '1980-01-15',
      retirement_year: 2045,
      gross_salary: 120000,
      contrib_401k_pct: 0.06,
    });

    const person = db.prepare('SELECT * FROM persons WHERE id = ?').get(personId) as Record<string, unknown>;
    expect(person.birth_date).toBe('1980-01-15');
    expect(person.retirement_year).toBe(2045);
    expect(person.gross_salary).toBe(120000);
    expect(person.contrib_401k_pct).toBe(0.06);
  });

  it('should update existing person on second upsert (same scenario + slot)', () => {
    const { scenarioId } = createTestScenario(db);
    const id1 = invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 1, gross_salary: 100000 });
    const id2 = invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 1, gross_salary: 110000 });

    expect(id1).toBe(id2); // same person
    const person = db.prepare('SELECT gross_salary FROM persons WHERE id = ?').get(id1) as { gross_salary: number };
    expect(person.gross_salary).toBe(110000);
  });

  it('should create person slot 2 for couple', () => {
    const { scenarioId } = createTestScenario(db);
    const id2 = invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 2, birth_date: '1982-06-01' });
    const person = db.prepare('SELECT * FROM persons WHERE id = ?').get(id2) as Record<string, unknown>;
    expect(person.slot).toBe(2);
    expect(person.birth_date).toBe('1982-06-01');
  });

  it('should delete a person and cascade their accounts and income streams', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const p2Id = invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 2 });

    invokeHandler('account:upsert', { person_id: p2Id, scenario_id: scenarioId, account_type: '401k' });
    invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: p2Id, type: 'social_security' });
    invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    invokeHandler('person:delete', scenarioId, 2);

    // Person, their accounts, and their income streams are gone …
    expect(db.prepare('SELECT COUNT(*) as c FROM persons WHERE id = ?').get(p2Id)).toEqual({ c: 0 });
    expect(db.prepare('SELECT COUNT(*) as c FROM accounts WHERE person_id = ?').get(p2Id)).toEqual({ c: 0 });
    expect(db.prepare('SELECT COUNT(*) as c FROM income_streams WHERE person_id = ?').get(p2Id)).toEqual({ c: 0 });
    // … while scenario-level records and the other person survive.
    expect(db.prepare('SELECT COUNT(*) as c FROM persons WHERE id = ?').get(personId)).toEqual({ c: 1 });
    expect(db.prepare('SELECT COUNT(*) as c FROM budget_items WHERE scenario_id = ?').get(scenarioId)).toEqual({ c: 1 });
  });

  it('should clear a survivor contribution target pointing at deleted accounts', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const p2Id = invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 2 });
    const p2Account = invokeHandler('account:upsert', { person_id: p2Id, scenario_id: scenarioId, account_type: '401k' });

    // P1 routes 401k contributions into P2's account.
    invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 1, contrib_target_account_id: p2Account });

    invokeHandler('person:delete', scenarioId, 2);

    // The dangling target must be cleared — otherwise the engine silently
    // drops P1's contributions (contributions.ts only credits existing accounts).
    const p1 = db
      .prepare('SELECT contrib_target_account_id FROM persons WHERE id = ?')
      .get(personId) as { contrib_target_account_id: number | null };
    expect(p1.contrib_target_account_id).toBeNull();
  });

  it('should leave an intact contribution target untouched', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const p2Id = invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 2 });
    const ownAccount = invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: '401k' });
    invokeHandler('account:upsert', { person_id: p2Id, scenario_id: scenarioId, account_type: 'ira' });

    invokeHandler('person:upsert', { scenario_id: scenarioId, slot: 1, contrib_target_account_id: ownAccount });
    invokeHandler('person:delete', scenarioId, 2);

    const p1 = db
      .prepare('SELECT contrib_target_account_id FROM persons WHERE id = ?')
      .get(personId) as { contrib_target_account_id: number | null };
    expect(p1.contrib_target_account_id).toBe(ownAccount);
  });

  it('should be a no-op for a nonexistent person', () => {
    const { scenarioId, personId } = createTestScenario(db);
    expect(() => invokeHandler('person:delete', scenarioId, 99)).not.toThrow();
    expect(db.prepare('SELECT COUNT(*) as c FROM persons WHERE id = ?').get(personId)).toEqual({ c: 1 });
  });
});

// ---------------------------------------------------------------------------
// Account CRUD
// ---------------------------------------------------------------------------
describe('Account handlers', () => {
  it('should create and list accounts', () => {
    const { scenarioId, personId } = createTestScenario(db);
    invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: '401k', balance: 50000 });
    invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: 'roth_ira', balance: 25000 });

    const accounts = invokeHandler('account:list', scenarioId);
    expect(accounts).toHaveLength(2);
    expect(accounts[0].account_type).toBe('401k');
    expect(accounts[1].account_type).toBe('roth_ira');
  });

  it('should update an existing account', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const id = invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: '401k', balance: 50000 });
    invokeHandler('account:upsert', { id, balance: 75000, equity_alloc_pct: 0.8 });

    const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Record<string, unknown>;
    expect(acc.balance).toBe(75000);
    expect(acc.equity_alloc_pct).toBe(0.8);
    expect(acc.account_type).toBe('401k'); // unchanged
  });

  it('should auto-increment sort_order on creation', () => {
    const { scenarioId, personId } = createTestScenario(db);
    invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: '401k' });
    invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: 'roth_ira' });
    invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: 'taxable' });

    const accounts = invokeHandler('account:list', scenarioId);
    expect(accounts.map((a: any) => a.sort_order)).toEqual([0, 1, 2]);
  });

  it('should persist reorder', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const id1 = invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: '401k' });
    const id2 = invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: 'roth_ira' });
    const id3 = invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: 'taxable' });

    // Reverse order
    invokeHandler('account:reorder', [id3, id2, id1]);

    const accounts = invokeHandler('account:list', scenarioId);
    expect(accounts[0].id).toBe(id3);
    expect(accounts[1].id).toBe(id2);
    expect(accounts[2].id).toBe(id1);
  });

  it('should delete an account', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const id = invokeHandler('account:upsert', { person_id: personId, scenario_id: scenarioId, account_type: '401k' });
    invokeHandler('account:delete', id);

    const accounts = invokeHandler('account:list', scenarioId);
    expect(accounts).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Budget Item CRUD — THIS IS THE KEY AREA FOR THE REPORTED BUG
// ---------------------------------------------------------------------------
describe('Budget item handlers', () => {
  it('should create a budget item with all amounts at 0', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    const item = db.prepare('SELECT * FROM budget_items WHERE id = ?').get(id) as Record<string, unknown>;
    expect(item.amount_targeted).toBe(0);
    expect(item.amount_fallback).toBe(0);
    expect(item.amount_lean).toBe(0);
    expect(item.category).toBe('essentials');
  });

  it('should update ONLY amount_fallback without touching targeted or lean', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    // Update ONLY fallback — this is the exact operation the user reported as broken
    invokeHandler('budget_item:upsert', { id, amount_fallback: 500 });

    const item = db.prepare('SELECT * FROM budget_items WHERE id = ?').get(id) as Record<string, unknown>;
    expect(item.amount_targeted).toBe(0);   // MUST remain 0
    expect(item.amount_fallback).toBe(500); // MUST be updated to 500
    expect(item.amount_lean).toBe(0);       // MUST remain 0
  });

  it('should update ONLY amount_targeted without touching fallback or lean', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    invokeHandler('budget_item:upsert', { id, amount_targeted: 1000 });

    const item = db.prepare('SELECT * FROM budget_items WHERE id = ?').get(id) as Record<string, unknown>;
    expect(item.amount_targeted).toBe(1000);
    expect(item.amount_fallback).toBe(0);
    expect(item.amount_lean).toBe(0);
  });

  it('should update ONLY amount_lean without touching targeted or fallback', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    invokeHandler('budget_item:upsert', { id, amount_lean: 300 });

    const item = db.prepare('SELECT * FROM budget_items WHERE id = ?').get(id) as Record<string, unknown>;
    expect(item.amount_targeted).toBe(0);
    expect(item.amount_lean).toBe(300);
    expect(item.amount_fallback).toBe(0);
  });

  it('should update all three tiers independently in sequence', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    invokeHandler('budget_item:upsert', { id, amount_fallback: 500 });
    invokeHandler('budget_item:upsert', { id, amount_lean: 300 });
    invokeHandler('budget_item:upsert', { id, amount_targeted: 1000 });

    const item = db.prepare('SELECT * FROM budget_items WHERE id = ?').get(id) as Record<string, unknown>;
    expect(item.amount_targeted).toBe(1000);
    expect(item.amount_fallback).toBe(500);
    expect(item.amount_lean).toBe(300);
  });

  it('should update label without affecting amounts', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });
    invokeHandler('budget_item:upsert', { id, amount_targeted: 1000, amount_fallback: 800 });
    invokeHandler('budget_item:upsert', { id, label: 'Groceries' });

    const item = db.prepare('SELECT * FROM budget_items WHERE id = ?').get(id) as Record<string, unknown>;
    expect(item.label).toBe('Groceries');
    expect(item.amount_targeted).toBe(1000); // unchanged
    expect(item.amount_fallback).toBe(800);  // unchanged
  });

  it('should list items in sort_order', () => {
    const { scenarioId } = createTestScenario(db);
    invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });
    invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });
    invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'healthcare' });

    const items = invokeHandler('budget_item:list', scenarioId);
    expect(items).toHaveLength(3);
    expect(items[0].sort_order).toBeLessThan(items[1].sort_order);
  });

  it('should reorder budget items', () => {
    const { scenarioId } = createTestScenario(db);
    const id1 = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });
    const id2 = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });

    invokeHandler('budget_item:reorder', [id2, id1]);

    const items = invokeHandler('budget_item:list', scenarioId);
    expect(items[0].id).toBe(id2);
    expect(items[1].id).toBe(id1);
  });

  it('should delete a budget item', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });
    invokeHandler('budget_item:delete', id);

    const items = invokeHandler('budget_item:list', scenarioId);
    expect(items).toHaveLength(0);
  });

  it('should handle multiple categories correctly', () => {
    const { scenarioId } = createTestScenario(db);
    const id1 = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'essentials' });
    const id2 = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'healthcare' });
    const id3 = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'discretionary' });
    const id4 = invokeHandler('budget_item:upsert', { scenario_id: scenarioId, category: 'giving' });

    invokeHandler('budget_item:upsert', { id: id1, amount_targeted: 2000, amount_fallback: 1500, amount_lean: 1000 });
    invokeHandler('budget_item:upsert', { id: id2, amount_targeted: 500, amount_fallback: 500, amount_lean: 400 });
    invokeHandler('budget_item:upsert', { id: id3, amount_targeted: 800, amount_fallback: 400, amount_lean: 200 });
    invokeHandler('budget_item:upsert', { id: id4, amount_targeted: 300, amount_fallback: 200, amount_lean: 100 });

    const items = invokeHandler('budget_item:list', scenarioId);
    expect(items).toHaveLength(4);

    const essentials = items.find((i: any) => i.category === 'essentials');
    expect(essentials.amount_targeted).toBe(2000);
    expect(essentials.amount_fallback).toBe(1500);
    expect(essentials.amount_lean).toBe(1000);

    const giving = items.find((i: any) => i.category === 'giving');
    expect(giving.amount_fallback).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// Income Stream CRUD
// ---------------------------------------------------------------------------
describe('Income stream handlers', () => {
  it('should create income streams of different types', () => {
    const { scenarioId, personId } = createTestScenario(db);

    invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'social_security', amount: 30000 });
    invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'pension', amount: 20000 });
    invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'annuity', amount: 15000, annuity_type: 'non_qualified' });
    invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'other', amount: 5000 });

    const streams = invokeHandler('income_stream:list', scenarioId);
    expect(streams).toHaveLength(4);
    expect(streams.map((s: any) => s.type)).toEqual(['social_security', 'pension', 'annuity', 'other']);
  });

  it('should update annuity-specific fields', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const id = invokeHandler('income_stream:upsert', {
      scenario_id: scenarioId, person_id: personId, type: 'annuity', amount: 15000,
    });

    invokeHandler('income_stream:upsert', {
      id,
      annuity_type: 'non_qualified',
      annuity_cost_basis: 100000,
      annuity_expected_return: 0.04,
    });

    const stream = db.prepare('SELECT * FROM income_streams WHERE id = ?').get(id) as Record<string, unknown>;
    expect(stream.annuity_type).toBe('non_qualified');
    expect(stream.annuity_cost_basis).toBe(100000);
    expect(stream.annuity_expected_return).toBe(0.04);
  });

  it('should reorder income streams', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const id1 = invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'social_security' });
    const id2 = invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'pension' });

    invokeHandler('income_stream:reorder', [id2, id1]);

    const streams = invokeHandler('income_stream:list', scenarioId);
    expect(streams[0].id).toBe(id2);
    expect(streams[1].id).toBe(id1);
  });

  it('should delete an income stream', () => {
    const { scenarioId, personId } = createTestScenario(db);
    const id = invokeHandler('income_stream:upsert', { scenario_id: scenarioId, person_id: personId, type: 'pension' });
    invokeHandler('income_stream:delete', id);

    expect(invokeHandler('income_stream:list', scenarioId)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Stock Lot CRUD
// ---------------------------------------------------------------------------
describe('Stock lot handlers', () => {
  it('should create vested and unvested lots', () => {
    const { scenarioId } = createTestScenario(db);
    invokeHandler('stock_lot:upsert', {
      scenario_id: scenarioId, lot_type: 'vested',
      shares: 100, cost_basis_per_share: 50, assumed_price: 150,
    });
    invokeHandler('stock_lot:upsert', {
      scenario_id: scenarioId, lot_type: 'unvested',
      shares: 200, vest_date: '2027-06-15', assumed_price: 150,
    });

    const lots = invokeHandler('stock_lot:list', scenarioId);
    expect(lots).toHaveLength(2);

    const vested = lots.find((l: any) => l.lot_type === 'vested');
    expect(vested.shares).toBe(100);
    expect(vested.cost_basis_per_share).toBe(50);

    const unvested = lots.find((l: any) => l.lot_type === 'unvested');
    expect(unvested.shares).toBe(200);
    expect(unvested.vest_date).toBe('2027-06-15');
  });

  it('should update a stock lot', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('stock_lot:upsert', {
      scenario_id: scenarioId, lot_type: 'vested', shares: 100, assumed_price: 150,
    });

    invokeHandler('stock_lot:upsert', { id, assumed_price: 175, shares: 150 });

    const lot = db.prepare('SELECT * FROM stock_lots WHERE id = ?').get(id) as Record<string, unknown>;
    expect(lot.assumed_price).toBe(175);
    expect(lot.shares).toBe(150);
  });

  it('should store and clear an explicit term on a lot', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('stock_lot:upsert', {
      scenario_id: scenarioId, lot_type: 'vested', shares: 100, term: 'Short',
    });

    let lot = db.prepare('SELECT * FROM stock_lots WHERE id = ?').get(id) as Record<string, unknown>;
    expect(lot.term).toBe('Short');

    // Clearing the label (null) reverts the engine to deriving the term.
    invokeHandler('stock_lot:upsert', { id, term: null });
    lot = db.prepare('SELECT * FROM stock_lots WHERE id = ?').get(id) as Record<string, unknown>;
    expect(lot.term).toBeNull();
  });

  it('should reorder stock lots', () => {
    const { scenarioId } = createTestScenario(db);
    const id1 = invokeHandler('stock_lot:upsert', { scenario_id: scenarioId, lot_type: 'vested' });
    const id2 = invokeHandler('stock_lot:upsert', { scenario_id: scenarioId, lot_type: 'vested' });

    invokeHandler('stock_lot:reorder', [id2, id1]);

    const lots = invokeHandler('stock_lot:list', scenarioId);
    expect(lots[0].id).toBe(id2);
    expect(lots[1].id).toBe(id1);
  });

  it('should delete a stock lot', () => {
    const { scenarioId } = createTestScenario(db);
    const id = invokeHandler('stock_lot:upsert', { scenario_id: scenarioId, lot_type: 'vested' });
    invokeHandler('stock_lot:delete', id);

    expect(invokeHandler('stock_lot:list', scenarioId)).toHaveLength(0);
  });
});
