
import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { IncomeStreamSchema } from './schemas';

export function registerIncomeStreamHandlers(): void {
  const db = getDb();

  ipcMain.handle('income_stream:list', (_event, scenarioId: number) => {
    return db
      .prepare('SELECT * FROM income_streams WHERE scenario_id = ? ORDER BY sort_order')
      .all(scenarioId);
  });


  ipcMain.handle('income_stream:upsert', (_event, data: Record<string, unknown>) => {
    const { id } = data;

    const allowed = [
      'type', 'label', 'amount', 'start_year', 'end_year',
      'has_cola', 'cola_effectiveness', 'survivor_pct',
      'annuity_type', 'annuity_cost_basis', 'annuity_expected_return',
      'annuity_basis_recovered', 'sort_order',
    ];

    if (id) {
      const fields = Object.keys(data).filter(k => allowed.includes(k) && data[k] !== undefined);
      if (fields.length === 0) return id;

      const sets = fields.map(k => `${k} = ?`).join(', ');
      const values = fields.map(k => data[k]);
      db.prepare(`UPDATE income_streams SET ${sets} WHERE id = ?`).run(...values, id);
      return id;
    } else {
      // Validate input for inserts
      const parsed = IncomeStreamSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error('Invalid income stream data: ' + parsed.error.message);
      }
      const { scenario_id, person_id, type } = parsed.data;

      if (!scenario_id || !type) {
        throw new Error('scenario_id and type required for new income stream');
      }
      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM income_streams WHERE scenario_id = ?')
        .get(scenario_id) as { next: number };

      const result = db
        .prepare(`
          INSERT INTO income_streams (scenario_id, person_id, type, label, amount, start_year, end_year,
            has_cola, cola_effectiveness, survivor_pct, annuity_type, annuity_cost_basis,
            annuity_expected_return, annuity_basis_recovered, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1.0, ?, ?, ?, ?, 0, ?)
        `)
        .run(
          scenario_id,
          person_id ?? null,
          type,
          parsed.data.label ?? null,
          parsed.data.amount ?? null,
          parsed.data.start_year ?? null,
          parsed.data.end_year ?? null,
          parsed.data.survivor_pct ?? null,
          parsed.data.annuity_type ?? null,
          parsed.data.annuity_cost_basis ?? null,
          parsed.data.annuity_expected_return ?? null,
          maxOrder.next,
        );
      return result.lastInsertRowid as number;
    }
  });

  ipcMain.handle('income_stream:delete', (_event, id: number) => {
    db.prepare('DELETE FROM income_streams WHERE id = ?').run(id);
  });

  ipcMain.handle('income_stream:reorder', (_event, ids: number[]) => {
    const stmt = db.prepare('UPDATE income_streams SET sort_order = ? WHERE id = ?');
    const tx = db.transaction(() => {
      ids.forEach((id, idx) => stmt.run(idx, id));
    });
    tx();
  });
}
