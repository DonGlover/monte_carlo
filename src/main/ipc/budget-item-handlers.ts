
import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { BudgetItemSchema } from './schemas';

export function registerBudgetItemHandlers(): void {
  // NOTE: call getDb() inside each handler invocation — capturing it here at
  // registration time would leave a stale (closed) connection after app:reset.

  ipcMain.handle('budget_item:list', (_event, scenarioId: number) => {
    const db = getDb();
    return db
      .prepare('SELECT * FROM budget_items WHERE scenario_id = ? ORDER BY sort_order')
      .all(scenarioId);
  });


  ipcMain.handle('budget_item:upsert', (_event, data: Record<string, unknown>) => {
    const db = getDb();
    const { id } = data;

    const allowed = [
      'category', 'label', 'amount_targeted', 'amount_fallback',
      'amount_lean', 'notes', 'sort_order',
    ];

    if (id) {
      const fields = Object.keys(data).filter(k => allowed.includes(k) && data[k] !== undefined);
      if (fields.length === 0) return id;

      const sets = fields.map(k => `${k} = ?`).join(', ');
      const values = fields.map(k => data[k]);
      db.prepare(`UPDATE budget_items SET ${sets} WHERE id = ?`).run(...values, id);
      return id;
    } else {
      // Validate input for inserts
      const parsed = BudgetItemSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error('Invalid budget item data: ' + parsed.error.message);
      }
      const { scenario_id, category } = parsed.data;

      if (!scenario_id || !category) {
        throw new Error('scenario_id and category required for new budget item');
      }
      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM budget_items WHERE scenario_id = ?')
        .get(scenario_id) as { next: number };

      const result = db
        .prepare(`
          INSERT INTO budget_items (scenario_id, category, label, amount_targeted, amount_fallback, amount_lean, notes, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          scenario_id,
          category,
          parsed.data.label ?? null,
          parsed.data.amount_targeted ?? 0,
          parsed.data.amount_fallback ?? 0,
          parsed.data.amount_lean ?? 0,
          parsed.data.notes ?? null,
          maxOrder.next,
        );
      return result.lastInsertRowid as number;
    }
  });

  ipcMain.handle('budget_item:delete', (_event, id: number) => {
    const db = getDb();
    db.prepare('DELETE FROM budget_items WHERE id = ?').run(id);
  });

  ipcMain.handle('budget_item:reorder', (_event, ids: number[]) => {
    const db = getDb();
    const stmt = db.prepare('UPDATE budget_items SET sort_order = ? WHERE id = ?');
    const tx = db.transaction(() => {
      ids.forEach((id, idx) => stmt.run(idx, id));
    });
    tx();
  });
}
