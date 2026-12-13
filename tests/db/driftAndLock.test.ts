import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';
import { schema } from '@/db/schema';
import {
  detectSchemaDriftForFile,
  detectSchemaDriftOnConnection,
  normalizeDdlSql,
} from '@/db/migration/driftDetector';
import {
  resolveMigrationLockPath,
  withDatabaseMigrationLock,
} from '@/db/migration/migrationLock';

describe('driftDetector & migrationLock', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flightsentry-drift-lock-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('normalizeDdlSql', () => {
    it('normalizes comments, IF NOT EXISTS, whitespace, and casing outside string literals', () => {
      const sqlA = `
        -- Comment line
        CREATE TABLE IF NOT EXISTS flights (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          status TEXT NOT NULL DEFAULT 'Watching' CHECK (status IN ('Watching', 'Booked'))
        );
      `;
      const sqlB = `CREATE TABLE flights(id integer primary key autoincrement, status text not null default 'Watching' check(status in('Watching','Booked')))`;

      expect(normalizeDdlSql(sqlA)).toBe(normalizeDdlSql(sqlB));
      // String literal casing ('Watching' vs 'watching') must NOT be collapsed
      const sqlDifferentLiteral = `CREATE TABLE flights(id integer primary key autoincrement, status text not null default 'watching' check(status in('Watching','Booked')))`;
      expect(normalizeDdlSql(sqlA)).not.toBe(normalizeDdlSql(sqlDifferentLiteral));
    });
  });

  describe('detectSchemaDriftOnConnection & detectSchemaDriftForFile', () => {
    it('reports zero drift for a fresh database initialized from schema.ts', () => {
      const dbPath = path.join(tempDir, 'flightsentry.db');
      const conn = new Database(dbPath);
      conn.pragma('journal_mode = WAL');
      conn.pragma('foreign_keys = ON');
      initDb(conn);
      conn.close();

      const report = detectSchemaDriftForFile(dbPath);
      expect(report.hasDrift).toBe(false);
      expect(report.reasons).toEqual([]);
      expect(report.referenceTables).toContain('flights');
      expect(report.referenceTables).toContain('auth_passkeys');
    });

    it('detects missing columns, extra legacy columns, missing tables, and retired tables', () => {
      const legacyConn = new Database(':memory:');
      // Strip ignoredItineraries from flights and add a retired legacy column + retired table
      const mutatedSchema =
        schema.replace(
          "ignoredItineraries TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(ignoredItineraries)),",
          'legacyFliFlag INTEGER DEFAULT 0,'
        ) + '\nCREATE TABLE legacy_retired_table (id INTEGER PRIMARY KEY);';

      legacyConn.exec(mutatedSchema);
      legacyConn.exec('DROP TABLE api_key_rate_limits;');

      const report = detectSchemaDriftOnConnection(legacyConn);
      legacyConn.close();

      expect(report.hasDrift).toBe(true);
      expect(report.reasons).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'column_mismatch', target: 'flights' }),
          expect.objectContaining({ kind: 'missing_table', target: 'api_key_rate_limits' }),
          expect.objectContaining({ kind: 'extra_table', target: 'legacy_retired_table' }),
        ])
      );
    });

    it('detects tightened CHECK constraints and missing/extra indexes even when columns match', () => {
      const conn = new Database(':memory:');
      // Same columns, but maxStoredItineraries CHECK bound differs (6..20 instead of 6..24)
      const alteredCheckSchema = schema.replace(
        'maxStoredItineraries BETWEEN 6 AND 24',
        'maxStoredItineraries BETWEEN 6 AND 20'
      );
      conn.exec(alteredCheckSchema);
      conn.exec('DROP INDEX idx_price_history_flight_checked;');
      conn.exec('CREATE INDEX idx_retired_custom ON flights(origin);');

      const report = detectSchemaDriftOnConnection(conn);
      conn.close();

      expect(report.hasDrift).toBe(true);
      expect(report.reasons).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'table_sql_mismatch', target: 'settings' }),
          expect.objectContaining({
            kind: 'missing_index',
            target: 'idx_price_history_flight_checked',
          }),
          expect.objectContaining({ kind: 'extra_index', target: 'idx_retired_custom' }),
        ])
      );
    });

    it('detects foreign key ON DELETE action changes', () => {
      const conn = new Database(':memory:');
      const alteredFkSchema = schema.replace(
        'FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE',
        'FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE NO ACTION'
      );
      conn.exec(alteredFkSchema);

      const report = detectSchemaDriftOnConnection(conn);
      conn.close();

      expect(report.hasDrift).toBe(true);
      expect(report.reasons).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'foreign_key_mismatch', target: 'price_history' }),
        ])
      );
    });
  });

  describe('withDatabaseMigrationLock', () => {
    it('creates a 0600 lock file while executing and removes it cleanly afterward', () => {
      const dbPath = path.join(tempDir, 'flightsentry.db');
      const lockPath = resolveMigrationLockPath(dbPath);

      const value = withDatabaseMigrationLock(dbPath, () => {
        expect(fs.existsSync(lockPath)).toBe(true);
        const mode = fs.statSync(lockPath).mode & 0o777;
        expect(mode).toBe(0o600);
        const content = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        expect(content.pid).toBe(process.pid);
        return 42;
      });

      expect(value).toBe(42);
      expect(fs.existsSync(lockPath)).toBe(false);
    });

    it('reclaims stale lock files left behind by dead PIDs', () => {
      const dbPath = path.join(tempDir, 'flightsentry.db');
      const lockPath = resolveMigrationLockPath(dbPath);

      // Write a lock file referencing a non-existent dead PID
      fs.writeFileSync(
        lockPath,
        JSON.stringify({ pid: 999_999_991, createdAtMs: Date.now() }),
        { mode: 0o600 }
      );

      const executed = withDatabaseMigrationLock(dbPath, () => 'recovered');
      expect(executed).toBe('recovered');
      expect(fs.existsSync(lockPath)).toBe(false);
    });

    it('times out cleanly if an active live-PID lock is held past waitTimeoutMs', () => {
      const dbPath = path.join(tempDir, 'flightsentry.db');
      const lockPath = resolveMigrationLockPath(dbPath);

      // Simulate an active lock held by a live PID (process.pid) that is fresh
      fs.writeFileSync(
        lockPath,
        JSON.stringify({ pid: process.pid, createdAtMs: Date.now() }),
        { mode: 0o600 }
      );

      expect(() =>
        withDatabaseMigrationLock(dbPath, () => 'should-not-run', {
          waitTimeoutMs: 120,
          pollIntervalMs: 30,
          staleLockMs: 60_000,
        })
      ).toThrow(/Timed out after 120ms/i);

      // Live lock file was not unlinked by the timed-out waiter
      expect(fs.existsSync(lockPath)).toBe(true);
    });
  });
});