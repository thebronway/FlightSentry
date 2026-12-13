import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';
import {
  createPreMigrationSnapshot,
  deleteAutoSnapshot,
  getAutoSnapshotsDir,
  isValidAutoSnapshotFilename,
  listAutoSnapshots,
  resolveAutoSnapshotFilePath,
} from '@/db/migration/snapshots';

describe('pre-migration auto-snapshots (VACUUM INTO, 0600 permissions & bounded retention)', () => {
  let tempDir: string;
  let dbPath: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flightsentry-snapshots-'));
    dbPath = path.join(tempDir, 'flightsentry.db');

    const conn = new Database(dbPath);
    conn.pragma('journal_mode = WAL');
    conn.pragma('foreign_keys = ON');
    initDb(conn);
    conn.prepare("UPDATE settings SET currency = 'EUR', serpApiKey = 'v1:raw:cipher:payload' WHERE id = 1").run();
    conn.close();
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates a consistent 0600 binary snapshot via VACUUM INTO preserving raw WAL data', () => {
    const fixedDate = new Date('2026-12-12T20:15:30.123Z');
    const created = createPreMigrationSnapshot({
      dbFilePath: dbPath,
      appVersion: '1.0.36',
      date: fixedDate,
    });

    expect(created.fileName).toBe('flightsentry-pre-v1.0.36-20261212T201530123Z.db');
    expect(created.appVersion).toBe('1.0.36');
    expect(created.createdAt).toBe('2026-12-12T20:15:30.123Z');
    expect(created.sizeBytes).toBeGreaterThan(0);

    const snapshotPath = resolveAutoSnapshotFilePath(created.fileName, dbPath);
    expect(fs.existsSync(snapshotPath)).toBe(true);

    const fileMode = fs.statSync(snapshotPath).mode & 0o777;
    expect(fileMode).toBe(0o600);

    const dirMode = fs.statSync(getAutoSnapshotsDir(dbPath)).mode & 0o777;
    expect(dirMode).toBe(0o700);

    const verifyConn = new Database(snapshotPath, { readonly: true });
    const row = verifyConn
      .prepare('SELECT currency, serpApiKey FROM settings WHERE id = 1')
      .get() as { currency: string; serpApiKey: string };
    verifyConn.close();

    expect(row).toEqual({
      currency: 'EUR',
      serpApiKey: 'v1:raw:cipher:payload',
    });
  });

  it('prunes older auto-snapshots beyond the 5-snapshot retention cap while keeping newest first', () => {
    const createdNames: string[] = [];

    for (let i = 0; i < 7; i++) {
      const snap = createPreMigrationSnapshot({
        dbFilePath: dbPath,
        appVersion: `1.0.${30 + i}`,
        date: new Date(Date.UTC(2026, 11, 1 + i, 12, 0, 0, 0)),
        maxRetained: 5,
      });
      createdNames.push(snap.fileName);
    }

    const listed = listAutoSnapshots(dbPath);
    expect(listed).toHaveLength(5);

    // Newest 5 (indices 6, 5, 4, 3, 2) retained in newest-first order
    expect(listed.map((s) => s.fileName)).toEqual([
      createdNames[6],
      createdNames[5],
      createdNames[4],
      createdNames[3],
      createdNames[2],
    ]);

    // Oldest 2 pruned from disk
    expect(fs.existsSync(path.join(getAutoSnapshotsDir(dbPath), createdNames[0]))).toBe(false);
    expect(fs.existsSync(path.join(getAutoSnapshotsDir(dbPath), createdNames[1]))).toBe(false);

    // Deleting a valid snapshot removes it and returns true
    expect(deleteAutoSnapshot(createdNames[6], dbPath)).toBe(true);
    expect(deleteAutoSnapshot(createdNames[6], dbPath)).toBe(false);
    expect(listAutoSnapshots(dbPath)).toHaveLength(4);
  });

  it('strictly blocks path traversal, dot-files, and non-matching filenames', () => {
    const maliciousInputs = [
      '../flightsentry.db',
      '../../etc/passwd',
      '.encryption_key',
      '.auth_secret',
      'flightsentry.db',
      'flightsentry-pre-v1.0.36-20261212T201530123Z.db/../../flightsentry.db',
      'flightsentry-backup-v1.0.35-2026-12-12.json',
      '',
    ];

    for (const bad of maliciousInputs) {
      expect(isValidAutoSnapshotFilename(bad)).toBe(false);
      expect(() => resolveAutoSnapshotFilePath(bad, dbPath)).toThrow(/Invalid snapshot/i);
      expect(() => deleteAutoSnapshot(bad, dbPath)).toThrow(/Invalid snapshot/i);
    }
  });
});