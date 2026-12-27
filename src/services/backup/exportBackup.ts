import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import packageInfo from '../../../package.json';
import db from '@/db';
import { settingsDb } from '@/db/settings';
import { imapAccountsDb } from '@/db/imapAccounts';
import { decryptIfEncrypted } from '@/services/crypto';
import { SETTINGS_SECRET_FIELDS } from '@/services/settings/secretMasking';
import { buildBackupDownloadFilename } from '@/utils/backupFilename';
import { BackupPayload, BackupScopes } from './types';

export { buildBackupDownloadFilename };

const SECRET_FIELD_SET = new Set<string>(SETTINGS_SECRET_FIELDS);

export function exportBackupJson(scopes: BackupScopes): BackupPayload {
  const payload: BackupPayload = {
    format: 'flightsentry-backup',
    schemaVersion: 1,
    appVersion: packageInfo.version,
    exportedAt: new Date().toISOString(),
    scopes: {
      settings: Boolean(scopes.settings),
      secrets: Boolean(scopes.secrets),
      flights: Boolean(scopes.flights),
    },
  };

  if (scopes.settings || scopes.secrets) {
    const rawSettings = settingsDb.get();
    const exportedSettings: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(rawSettings)) {
      if (key === 'id') continue;
      const isSecret = SECRET_FIELD_SET.has(key);
      if (isSecret && scopes.secrets) {
        exportedSettings[key] = value ?? null;
      } else if (!isSecret && scopes.settings) {
        exportedSettings[key] = value ?? null;
      }
    }

    payload.settings = exportedSettings;

    const accounts = imapAccountsDb.getAll();
    payload.imapAccounts = accounts.map((acc) => {
      const { encryptedPassword, ...rest } = acc;
      const entry: Record<string, unknown> = { ...rest };
      if (scopes.secrets) {
        entry.password = decryptIfEncrypted(encryptedPassword) ?? '';
      }
      return entry;
    });
  }

  if (scopes.flights) {
    const flights = db
      .prepare('SELECT * FROM flights ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    const priceHistory = db
      .prepare('SELECT * FROM price_history ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;

    const scheduleAlerts = db
      .prepare('SELECT * FROM flight_schedule_alerts ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;

    payload.flights = flights;
    payload.priceHistory = priceHistory;
    payload.scheduleAlerts = scheduleAlerts;
  }

  return payload;
}

export function createSqliteSnapshotFile(): { filePath: string; cleanup: () => void } {
  const tempPath = path.join(
    os.tmpdir(),
    `flightsentry-backup-${crypto.randomUUID()}.db`
  );

  try {
    db.prepare('VACUUM INTO ?').run(tempPath);
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }

  const cleanup = () => {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup errors
    }
  };

  return { filePath: tempPath, cleanup };
}