import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';
import { schema } from '@/db/schema';
import { ensureDatabaseMigrated } from '@/db/migration';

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

import { importBackupJson } from '@/services/backup';

const REMOVED = {
  dataSourceStrategy: 'serpapi,searchapi,openfarescraper',
  fallbackStrategyMode: 'balanced-usage',
  roundRobinIndex: 1,
  openfareScraperPrioritizeFirst: 0,
};

describe('routing settings removed in v1.1.17', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flightsentry-routing-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('drops the columns from a v1.1.16 database and keeps the other settings', () => {
    const dbPath = path.join(tempDir, 'flightsentry.db');
    const legacySchema = schema.replace(
      '    searchApiKey TEXT,\n',
      `    searchApiKey TEXT,
    dataSourceStrategy TEXT NOT NULL DEFAULT 'serpapi,searchapi,openfarescraper',
    fallbackStrategyMode TEXT NOT NULL DEFAULT 'sequential-query' CHECK (fallbackStrategyMode IN ('sequential-query', 'balanced-usage', 'exhaust-quota')),
    roundRobinIndex INTEGER NOT NULL DEFAULT 0 CHECK (roundRobinIndex >= 0),
    openfareScraperPrioritizeFirst INTEGER NOT NULL DEFAULT 1 CHECK (openfareScraperPrioritizeFirst IN (0, 1)),
`
    );
    expect(legacySchema).not.toBe(schema);

    const legacy = new Database(dbPath);
    legacy.exec(legacySchema);
    legacy
      .prepare(
        `INSERT INTO settings (id, serpApiEnabled, serpApiUsed, meteredFlexMultiCreditEnabled, dataSourceStrategy, fallbackStrategyMode, roundRobinIndex, openfareScraperPrioritizeFirst)
         VALUES (1, 1, 36, 1, @dataSourceStrategy, @fallbackStrategyMode, @roundRobinIndex, @openfareScraperPrioritizeFirst)`
      )
      .run(REMOVED);
    legacy.close();

    const result = ensureDatabaseMigrated(dbPath, { appVersion: '1.1.17' });
    expect(result.status).toBe('migrated');
    expect(result.snapshotFileName).toBeTruthy();

    const migrated = new Database(dbPath, { readonly: true });
    const row = migrated.prepare('SELECT * FROM settings WHERE id = 1').get() as Record<string, unknown>;
    migrated.close();
    expect(row).toMatchObject({ serpApiEnabled: 1, serpApiUsed: 36, meteredFlexMultiCreditEnabled: 1 });
    for (const key of Object.keys(REMOVED)) expect(row).not.toHaveProperty(key);
  });

  it('restores a v1.1.16 backup and ignores the removed settings', () => {
    testDb = new Database(':memory:');
    initDb(testDb);
    const summary = importBackupJson({
      format: 'flightsentry-backup',
      settings: { ...REMOVED, currency: 'EUR', serpApiEnabled: 1 },
    });
    expect(summary.settingsUpdated).toBe(true);
    expect(summary.strippedUnknownFields).toBe(4);
    expect(summary.warnings).toEqual([]);
    expect(testDb.prepare('SELECT currency, serpApiEnabled FROM settings').get()).toEqual({
      currency: 'EUR',
      serpApiEnabled: 1,
    });
    testDb.close();
  });
});
