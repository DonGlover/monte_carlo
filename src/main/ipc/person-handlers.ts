
import { ipcMain } from 'electron';
import { getDb } from '../database/connection';
import { PersonSchema } from './schemas';

export function registerPersonHandlers(): void {
  // NOTE: call getDb() inside each handler invocation — capturing it here at
  // registration time would leave a stale (closed) connection after app:reset.

  ipcMain.handle('person:upsert', (_event, data: Record<string, unknown>) => {
    const db = getDb();
    // Validate input
    const parsed = PersonSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error('Invalid person data: ' + parsed.error.message);
    }
    const { scenario_id, slot, ...fields } = parsed.data;

    const existing = db
      .prepare('SELECT id FROM persons WHERE scenario_id = ? AND slot = ?')
      .get(scenario_id, slot) as { id: number } | undefined;

    if (existing) {
      const allowed = [
        'birth_date', 'retirement_year', 'plan_through_year', 'gross_salary',
        'annual_raise_pct', 'glide_path_year', 'glide_path_amount',
        'contrib_401k_pct', 'contrib_employer_match_pct', 'contrib_employer_match_cap',
        'contrib_ira', 'contrib_roth_ira', 'contrib_taxable', 'auto_escalation_rate',
        'contrib_target_account_id', 'rmd_start_age',
      ];
      const updates = Object.keys(fields).filter(k => allowed.includes(k));
      if (updates.length === 0) return existing.id;

      const sets = updates.map(k => `${k} = ?`).join(', ');
      const values = updates.map(k => (fields as Record<string, unknown>)[k]);
      db.prepare(`UPDATE persons SET ${sets} WHERE id = ?`).run(...values, existing.id);
      return existing.id;
    } else {
      const result = db
        .prepare(`
          INSERT INTO persons (scenario_id, slot, contrib_401k_pct, contrib_employer_match_pct,
            contrib_employer_match_cap, contrib_ira, contrib_roth_ira, contrib_taxable, auto_escalation_rate)
          VALUES (?, ?, 0, 0, 0, 0, 0, 0, 0)
        `)
        .run(scenario_id, slot);

      const newId = result.lastInsertRowid as number;

      // Apply any provided fields
      const allowed = [
        'birth_date', 'retirement_year', 'plan_through_year', 'gross_salary',
        'annual_raise_pct', 'glide_path_year', 'glide_path_amount',
        'contrib_401k_pct', 'contrib_employer_match_pct', 'contrib_employer_match_cap',
        'contrib_ira', 'contrib_roth_ira', 'contrib_taxable', 'auto_escalation_rate',
        'contrib_target_account_id', 'rmd_start_age',
      ];
      const updates = Object.keys(fields).filter(k => allowed.includes(k));
      if (updates.length > 0) {
        const sets = updates.map(k => `${k} = ?`).join(', ');
        const values = updates.map(k => (fields as Record<string, unknown>)[k]);
        db.prepare(`UPDATE persons SET ${sets} WHERE id = ?`).run(...values, newId);
      }
      return newId;
    }
  });

  // Delete a person and (via ON DELETE CASCADE) their accounts and income
  // streams. Used when switching a couple household back to Single.
  ipcMain.handle('person:delete', (_event, scenarioId: number, slot: number) => {
    const db = getDb();

    const deletePerson = db.transaction(() => {
      const person = db
        .prepare('SELECT id FROM persons WHERE scenario_id = ? AND slot = ?')
        .get(scenarioId, slot) as { id: number } | undefined;
      if (!person) return;

      // These accounts go with the person via the FK cascade.
      const accountIds = (db
        .prepare('SELECT id FROM accounts WHERE person_id = ?')
        .all(person.id) as { id: number }[]).map(a => a.id);

      db.prepare('DELETE FROM persons WHERE id = ?').run(person.id);

      // Clear dangling contribution targets. contrib_target_account_id has
      // no FK constraint, and the engine silently drops 401k contributions
      // whose target account no longer exists (see contributions.ts), so a
      // survivor pointing at one of the removed accounts would otherwise
      // lose contributions with no error.
      if (accountIds.length > 0) {
        const placeholders = accountIds.map(() => '?').join(', ');
        db
          .prepare(`UPDATE persons SET contrib_target_account_id = NULL
                    WHERE contrib_target_account_id IN (${placeholders})`)
          .run(...accountIds);
      }
    });

    deletePerson();
  });
}
