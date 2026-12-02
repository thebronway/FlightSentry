import type Database from 'better-sqlite3';
import db from './index';
import { schema } from './schema';

export function initDb(targetDb?: InstanceType<typeof Database>): void {
  const conn = targetDb ?? db;
  conn.exec(schema);

  const now = new Date().toISOString();
  const initialTz =
    process.env.TZ && process.env.TZ.trim() ? process.env.TZ.trim() : 'UTC';

  conn
    .prepare(`
      INSERT OR IGNORE INTO settings (
        id, timezone, serpApiResetDate, searchApiResetDate
      ) VALUES (
        1, @timezone, date('now', 'start of month', '+1 month'), date('now', 'start of month', '+1 month')
      )
    `)
    .run({ timezone: initialTz });

  conn
    .prepare(`
      INSERT OR IGNORE INTO auth_config (
        id, enabled, username, passwordHash, passwordSalt, sessionDurationDays, updatedAt
      ) VALUES (1, 0, 'admin', NULL, NULL, 30, @now)
    `)
    .run({ now });

  conn
    .prepare(`
      INSERT OR IGNORE INTO release_sync_state (
        id, latestVersion, announcementsJson, lastCheckedAt, lastSyncStatus,
        dismissedUpdateVersion, dismissedUpdateUntil, dismissedAnnouncementIds
      ) VALUES (1, NULL, '[]', NULL, 'never', NULL, NULL, '[]')
    `)
    .run();
}