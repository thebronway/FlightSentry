import Database from 'better-sqlite3';
import { ensureParentDir, getDatabasePath } from '../utils/dataDir';
import { initDb } from './init';
import { ensureDatabaseMigrated } from './migration';

const dbPath = getDatabasePath();

let dbInstance: InstanceType<typeof Database> | null = null;

function getDb(): InstanceType<typeof Database> {
  if (!dbInstance) {
    ensureParentDir(dbPath);

    // Coordinate cross-process schema drift check, pre-migration snapshot, and atomic shadow-DB swap
    // BEFORE opening the long-lived WAL connection on this process.
    ensureDatabaseMigrated(dbPath);

    dbInstance = new Database(dbPath, { fileMustExist: false, timeout: 10000 });

    // Configure a 10-second busy timeout so concurrent processes wait for locks
    dbInstance.pragma('busy_timeout = 10000');

    // Enable Write-Ahead Logging for better concurrent performance (web + worker)
    dbInstance.pragma('journal_mode = WAL');

    // Enforce foreign keys
    dbInstance.pragma('foreign_keys = ON');

    // Initialize greenfield schema and singleton rows once per process
    initDb(dbInstance);
  }
  return dbInstance;
}

export function closeDb(): void {
  if (!dbInstance) return;
  const instance = dbInstance;
  dbInstance = null;
  try {
    if (instance.open) {
      try {
        instance.pragma('wal_checkpoint(TRUNCATE)');
      } catch (err) {
        console.warn('[DB] WAL checkpoint during shutdown skipped:', err);
      }
      instance.close();
    }
  } catch (err) {
    console.error('[DB] Error closing SQLite connection:', err);
  }
}

// Proxy all database operations lazily so importing `db` doesn't lock the database during Next.js build time
const db = new Proxy({} as InstanceType<typeof Database>, {
  get(_target, prop: string | symbol) {
    const instance = getDb();
    const value = (instance as any)[prop];
    if (typeof value === 'function') {
      return value.bind(instance);
    }
    return value;
  },
});

export default db;