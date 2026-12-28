
import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { IncomeStreamSchema, hasColaToInt } from './schemas';

export function registerIncomeStreamHandlers(): void {
  // NOTE: call getDb() inside each handler invocation — capturing it here at
  // registration time would leave a stale (closed) connection after app:reset.

  ipcMain.handle('income_stream:list', (_event, scenarioId: number) => {
    const db = getDb();
    return db
      .prepare('SELECT * FROM income_streams WHERE scenario_id = ? ORDER BY sort_order')
      .all(scenarioId);
  });


  ipcMain.handle('income_stream:upsert', (_event, data: Record<string, unknown>) => {
    const db = getDb();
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
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          scenario_id,
          person_id ?? null,
          type,
          parsed.data.label ?? null,
          parsed.data.amount ?? null,
          parsed.data.start_year ?? null,
          parsed.data.end_year ?? null,
          // Use client-provided values when present instead of silently
          // discarding them (previously hardcoded to 0 / 1.0 / 0).
          hasColaToInt(parsed.data.has_cola),
          parsed.data.cola_effectiveness ?? 1.0,
          parsed.data.survivor_pct ?? null,
          parsed.data.annuity_type ?? null,
          parsed.data.annuity_cost_basis ?? null,
          parsed.data.annuity_expected_return ?? null,
          parsed.data.annuity_basis_recovered ?? 0,
          maxOrder.next,
        );
      return result.lastInsertRowid as number;
    }
  });

  ipcMain.handle('income_stream:delete', (_event, id: number) => {
    const db = getDb();
    db.prepare('DELETE FROM income_streams WHERE id = ?').run(id);
  });

  ipcMain.handle('income_stream:reorder', (_event, ids: number[]) => {
    const db = getDb();
    const stmt = db.prepare('UPDATE income_streams SET sort_order = ? WHERE id = ?');
    const tx = db.transaction(() => {
      ids.forEach((id, idx) => stmt.run(idx, id));
    });
    tx();
  });
}
