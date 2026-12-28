
import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { AccountSchema } from './schemas';

export function registerAccountHandlers(): void {
  // NOTE: call getDb() inside each handler invocation — capturing it here at
  // registration time would leave a stale (closed) connection after app:reset.

  ipcMain.handle('account:list', (_event, scenarioId: number) => {
    const db = getDb();
    return db
      .prepare('SELECT * FROM accounts WHERE scenario_id = ? ORDER BY sort_order')
      .all(scenarioId);
  });


  ipcMain.handle('account:upsert', (_event, data: Record<string, unknown>) => {
    const db = getDb();
    const { id } = data;

    if (id) {
      const allowed = ['account_type', 'label', 'balance', 'equity_alloc_pct', 'cost_basis', 'sort_order'];
      const fields = Object.keys(data).filter(k => allowed.includes(k) && data[k] !== undefined);
      if (fields.length === 0) return id;

      const sets = fields.map(k => `${k} = ?`).join(', ');
      const values = fields.map(k => data[k]);
      db.prepare(`UPDATE accounts SET ${sets} WHERE id = ?`).run(...values, id);
      return id;
    } else {
      // Validate input for inserts
      const parsed = AccountSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error('Invalid account data: ' + parsed.error.message);
      }
      const { person_id, scenario_id, account_type, label, balance, equity_alloc_pct, cost_basis, sort_order } = parsed.data;

      if (!person_id || !scenario_id || !account_type) {
        throw new Error('person_id, scenario_id, and account_type required for new account');
      }
      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM accounts WHERE scenario_id = ?')
        .get(scenario_id) as { next: number };

      const result = db
        .prepare(`
          INSERT INTO accounts (person_id, scenario_id, account_type, label, balance, equity_alloc_pct, cost_basis, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          person_id,
          scenario_id,
          account_type,
          label ?? null,
          balance ?? 0,
          equity_alloc_pct ?? null,
          cost_basis ?? null,
          sort_order ?? maxOrder.next,
        );
      return result.lastInsertRowid as number;
    }
  });

  ipcMain.handle('account:delete', (_event, id: number) => {
    const db = getDb();
    db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  });

  ipcMain.handle('account:reorder', (_event, ids: number[]) => {
    const db = getDb();
    const stmt = db.prepare('UPDATE accounts SET sort_order = ? WHERE id = ?');
    const tx = db.transaction(() => {
      ids.forEach((id, idx) => stmt.run(idx, id));
    });
    tx();
  });
}
