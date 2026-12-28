import Database from 'better-sqlite3';

let db: Database.Database | null = null;

/** Initialise from Electron app path (normal runtime). */
export function openDb(dbPath: string): void {
  if (db) {
    return;
  }
  db = new Database(dbPath);
  // Enforce foreign keys so ON DELETE CASCADE actually cascades. SQLite
  // defaults this to OFF per connection; without it, deleting a scenario
  // orphans persons/accounts/income_streams/budget_items/stock_lots/runs.
  db.pragma('foreign_keys = ON');
}

/** Inject an already-opened database (used by tests). */
export function setDb(database: Database.Database): void {
  db = database;
}

export function getDb(): Database.Database {
  if (!db) {
    throw new Error('Database has not been opened. Call openDb() first.');
  }
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
