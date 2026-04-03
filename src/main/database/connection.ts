import Database from 'better-sqlite3';

let db: Database.Database | null = null;
let currentDbPath: string | null = null;

/** Initialise from Electron app path (normal runtime). */
export function openDb(dbPath: string): Database.Database {
  if (!db) {
    currentDbPath = dbPath;
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

/** Inject an already-opened database (used by tests). */
export function setDb(database: Database.Database): void {
  db = database;
}

export function getDb(): Database.Database {
  if (!db) throw new Error('Database not initialised — call openDb() or setDb() first');
  return db;
}

export function getDbPath(): string {
  if (!currentDbPath) throw new Error('Database path not set — call openDb() first');
  return currentDbPath;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
