import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { NextRequest } from 'next/server';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';

let tempDir: string;
let dbPath: string;
let testDb: InstanceType<typeof Database>;

vi.mock('@/db', () => ({
  default: new Proxy(
    {},
    {
      get(_target, prop: string | symbol) {
        const val = (testDb as any)[prop];
        return typeof val === 'function' ? val.bind(testDb) : val;
      },
    }
  ),
}));

import { createPreMigrationSnapshot, recordMigrationFailure, clearMigrationFailure } from '@/db/migration';
import { authDb } from '@/db/auth';
import { getUpdateBannerStatus } from '@/services/githubSync';
import { GET as listSnapshotsGet } from '@/app/api/settings/backup/snapshots/route';
import {
  GET as downloadSnapshotGet,
  DELETE as deleteSnapshotRoute,
} from '@/app/api/settings/backup/snapshots/[filename]/route';

describe('Auto-Snapshots API (/api/settings/backup/snapshots) & SystemBanners recovery status', () => {
  const originalDataDir = process.env.DATA_DIR;
  const originalDbPath = process.env.DATABASE_PATH;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flightsentry-snap-api-'));
    dbPath = path.join(tempDir, 'flightsentry.db');
    process.env.DATA_DIR = tempDir;
    process.env.DATABASE_PATH = dbPath;

    testDb = new Database(dbPath);
    testDb.pragma('journal_mode = WAL');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });

  afterEach(() => {
    testDb.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (originalDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = originalDataDir;
    if (originalDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = originalDbPath;
  });

  it('lists, downloads binary .db snapshot, and deletes snapshot via authenticated routes', async () => {
    const snap = createPreMigrationSnapshot({
      dbFilePath: dbPath,
      appVersion: '1.0.36',
      date: new Date('2026-12-12T20:15:30.123Z'),
    });

    // 1. GET list
    const listReq = new NextRequest('http://localhost:4000/api/settings/backup/snapshots', {
      method: 'GET',
    });
    const listRes = await listSnapshotsGet(listReq);
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.retentionLimit).toBe(5);
    expect(listJson.snapshots).toHaveLength(1);
    expect(listJson.snapshots[0].fileName).toBe(snap.fileName);

    // 2. GET download
    const dlReq = new NextRequest(
      `http://localhost:4000/api/settings/backup/snapshots/${encodeURIComponent(snap.fileName)}`,
      { method: 'GET' }
    );
    const dlRes = await downloadSnapshotGet(dlReq, { params: { filename: snap.fileName } });
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get('Content-Type')).toBe('application/vnd.sqlite3');
    expect(dlRes.headers.get('Content-Disposition')).toContain(snap.fileName);

    const downloadedBytes = Buffer.from(await dlRes.arrayBuffer());
    expect(downloadedBytes.subarray(0, 15).toString('utf8')).toBe('SQLite format 3');

    // 3. DELETE snapshot (with same-origin Origin header)
    const delReq = new NextRequest(
      `http://localhost:4000/api/settings/backup/snapshots/${encodeURIComponent(snap.fileName)}`,
      {
        method: 'DELETE',
        headers: { Origin: 'http://localhost:4000' },
      }
    );
    const delRes = await deleteSnapshotRoute(delReq, { params: { filename: snap.fileName } });
    expect(delRes.status).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.success).toBe(true);
    expect(delJson.snapshots).toHaveLength(0);
  });

  it('rejects path-traversal filenames with 400 and blocks unauthenticated callers with 401 when auth is enabled', async () => {
    const badReq = new NextRequest(
      'http://localhost:4000/api/settings/backup/snapshots/..%2Fflightsentry.db',
      { method: 'GET' }
    );
    const badRes = await downloadSnapshotGet(badReq, {
      params: { filename: '../flightsentry.db' },
    });
    expect(badRes.status).toBe(400);

    // Enable authentication and verify unauthenticated access is rejected with 401
    authDb.enableOrUpdateCredentials({
      username: 'admin',
      passwordHash: 'aa'.repeat(64),
      passwordSalt: 'bb'.repeat(32),
    });

    const unauthListReq = new NextRequest('http://localhost:4000/api/settings/backup/snapshots', {
      method: 'GET',
    });
    const unauthListRes = await listSnapshotsGet(unauthListReq);
    expect(unauthListRes.status).toBe(401);
  });

  it('surfaces migrationFailure in getUpdateBannerStatus() when fail-safe recovery is active and clears it cleanly', async () => {
    const initialStatus = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
    expect(initialStatus.migrationFailure).toBeNull();

    recordMigrationFailure(
      {
        targetVersion: '1.0.36',
        failedAt: '2026-12-12T20:30:00.000Z',
        reason: 'Shadow database foreign_key_check failed',
        snapshotFileName: 'flightsentry-pre-v1.0.36-20261212T201530123Z.db',
      },
      dbPath
    );

    const failedStatus = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
    expect(failedStatus.migrationFailure).toEqual({
      targetVersion: '1.0.36',
      failedAt: '2026-12-12T20:30:00.000Z',
      reason: 'Shadow database foreign_key_check failed',
      snapshotFileName: 'flightsentry-pre-v1.0.36-20261212T201530123Z.db',
    });

    clearMigrationFailure(dbPath);
    const clearedStatus = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
    expect(clearedStatus.migrationFailure).toBeNull();
  });
});