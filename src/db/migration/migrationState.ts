import fs from 'fs';
import path from 'path';
import { ensureParentDir, getDatabasePath } from '@/utils/dataDir';
import { MigrationFailureRecord } from './types';

export const MIGRATION_ERROR_FILENAME = '.db_migration_error.json';

export function resolveMigrationErrorFilePath(dbFilePath?: string): string {
  const resolvedDb = path.resolve(dbFilePath || getDatabasePath());
  return path.join(path.dirname(resolvedDb), MIGRATION_ERROR_FILENAME);
}

function sanitizeErrorReason(rawReason: string): string {
  const collapsed = (rawReason || 'Unknown schema migration failure')
    .replace(/\s+/g, ' ')
    .trim();
  return collapsed.slice(0, 400);
}

export function recordMigrationFailure(
  record: MigrationFailureRecord,
  dbFilePath?: string
): void {
  const errorPath = resolveMigrationErrorFilePath(dbFilePath);
  ensureParentDir(errorPath);

  const sanitized: MigrationFailureRecord = {
    targetVersion: record.targetVersion,
    failedAt: record.failedAt,
    reason: sanitizeErrorReason(record.reason),
    snapshotFileName: record.snapshotFileName ?? null,
  };

  fs.writeFileSync(errorPath, JSON.stringify(sanitized, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  try {
    fs.chmodSync(errorPath, 0o600);
  } catch {
    // Ignore chmod failures on non-POSIX volumes
  }
}

export function clearMigrationFailure(dbFilePath?: string): void {
  const errorPath = resolveMigrationErrorFilePath(dbFilePath);
  try {
    if (fs.existsSync(errorPath)) {
      fs.unlinkSync(errorPath);
    }
  } catch {
    // Ignore ENOENT races
  }
}

export function getDatabaseMigrationFailure(
  dbFilePath?: string
): MigrationFailureRecord | null {
  const errorPath = resolveMigrationErrorFilePath(dbFilePath);
  if (!fs.existsSync(errorPath)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(errorPath, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MigrationFailureRecord>;
    if (
      typeof parsed.targetVersion === 'string' &&
      typeof parsed.failedAt === 'string' &&
      typeof parsed.reason === 'string'
    ) {
      return {
        targetVersion: parsed.targetVersion,
        failedAt: parsed.failedAt,
        reason: parsed.reason,
        snapshotFileName:
          typeof parsed.snapshotFileName === 'string' ? parsed.snapshotFileName : null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function hasDatabaseMigrationFailure(dbFilePath?: string): boolean {
  return getDatabaseMigrationFailure(dbFilePath) !== null;
}