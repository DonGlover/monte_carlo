
import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { StockLotSchema } from './schemas';

export function registerStockLotHandlers(): void {
  const db = getDb();

  ipcMain.handle('stock_lot:list', (_event, scenarioId: number) => {
    return db
      .prepare('SELECT * FROM stock_lots WHERE scenario_id = ? ORDER BY sort_order')
      .all(scenarioId);
  });


  ipcMain.handle('stock_lot:upsert', (_event, data: Record<string, unknown>) => {
    const { id } = data;

    const allowed = [
      'lot_type', 'acquisition_date', 'vest_date', 'shares',
      'cost_basis_per_share', 'assumed_price', 'sale_year',
      'withholding_pct', 'sell_on_vest', 'loss_carryforward', 'sort_order',
    ];

    if (id) {
      const fields = Object.keys(data).filter(k => allowed.includes(k) && data[k] !== undefined);
      if (fields.length === 0) return id;

      const sets = fields.map(k => `${k} = ?`).join(', ');
      const values = fields.map(k => data[k]);
      db.prepare(`UPDATE stock_lots SET ${sets} WHERE id = ?`).run(...values, id);
      return id;
    } else {
      // Validate input for inserts
      const parsed = StockLotSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error('Invalid stock lot data: ' + parsed.error.message);
      }
      const { scenario_id, lot_type } = parsed.data;

      if (!scenario_id || !lot_type) {
        throw new Error('scenario_id and lot_type required for new stock lot');
      }
      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM stock_lots WHERE scenario_id = ?')
        .get(scenario_id) as { next: number };

      const result = db
        .prepare(`
          INSERT INTO stock_lots (scenario_id, lot_type, acquisition_date, vest_date, shares,
            cost_basis_per_share, assumed_price, sale_year, withholding_pct, sell_on_vest,
            loss_carryforward, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
        `)
        .run(
          scenario_id,
          lot_type,
          parsed.data.acquisition_date ?? null,
          parsed.data.vest_date ?? null,
          parsed.data.shares ?? null,
          parsed.data.cost_basis_per_share ?? null,
          parsed.data.assumed_price ?? null,
          parsed.data.sale_year ?? null,
          parsed.data.withholding_pct ?? null,
          parsed.data.loss_carryforward ?? null,
          maxOrder.next,
        );
      return result.lastInsertRowid as number;
    }
  });

  ipcMain.handle('stock_lot:delete', (_event, id: number) => {
    db.prepare('DELETE FROM stock_lots WHERE id = ?').run(id);
  });

  ipcMain.handle('stock_lot:reorder', (_event, ids: number[]) => {
    const stmt = db.prepare('UPDATE stock_lots SET sort_order = ? WHERE id = ?');
    const tx = db.transaction(() => {
      ids.forEach((id, idx) => stmt.run(idx, id));
    });
    tx();
  });
}
