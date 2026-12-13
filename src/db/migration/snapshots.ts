import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import packageInfo from '../../../package.json';
import { getDatabasePath } from '@/utils/dataDir';
import { AutoSnapshotMetadata } from './types';

export const DEFAULT_AUTO_SNAPSHOT_RETENTION = 5;

// Matches: flightsentry-pre-v1.0.36-20261212T201530123Z.db (with optional -1 collision suffix)
export const AUTO_SNAPSHOT_FILENAME_REGEX =
  /^flightsentry-pre-v(\d+\.\d+\.\d+)-(\d{8}T\d{9}Z)(?:-\d+)?\.db$/;

export function getAutoSnapshotsDir(dbFilePath?: string): string {
  const resolvedDb = path.resolve(dbFilePath || getDatabasePath());
  return path.join(path.dirname(resolvedDb), 'backups');
}

export function isValidAutoSnapshotFilename(fileName: string): boolean {
  if (!fileName || typeof fileName !== 'string') return false;
  if (path.basename(fileName) !== fileName) return false;
  return AUTO_SNAPSHOT_FILENAME_REGEX.test(fileName);
}

function formatCompactUtcTimestamp(date: Date): string {
  // 2026-12-12T20:15:30.123Z -> 20261212T201530123Z
  return date
    .toISOString()
    .replace(/[-:.]/g, '');
}

function parseTimestampFromFilename(compactTs: string): string | null {
  // 20261212T201530123Z -> 2026-12-12T20:15:30.123Z
  const match = compactTs.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z$/);
  if (!match) return null;
  const [, yyyy, mm, dd, hh, min, ss, mmm] = match;
  const iso = `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}.${mmm}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

export function buildPreMigrationSnapshotFilename(options?: {
  appVersion?: string;
  date?: Date;
  collisionIndex?: number;
}): string {
  const rawVersion = (options?.appVersion || packageInfo.version || '0.0.0')
    .trim()
    .replace(/^v/i, '');
  const cleanVersion = /^\d+\.\d+\.\d+$/.test(rawVersion) ? rawVersion : '0.0.0';
  const stamp = formatCompactUtcTimestamp(options?.date ?? new Date());
  const suffix =
    options?.collisionIndex && options.collisionIndex > 0 ? `-${options.collisionIndex}` : '';
  return `flightsentry-pre-v${cleanVersion}-${stamp}${suffix}.db`;
}

function ensureBackupsDir(backupsDir: string): void {
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(backupsDir, 0o700);
  } catch {
    // Ignore chmod failures on non-POSIX volumes
  }
}

/**
 * Resolves and validates an auto-snapshot path strictly inside `<dataDir>/backups`.
 * Throws if the filename is malformed or attempts path traversal.
 */
export function resolveAutoSnapshotFilePath(
  fileName: string,
  dbFilePath?: string
): string {
  if (!isValidAutoSnapshotFilename(fileName)) {
    throw new Error('Invalid snapshot filename.');
  }

  const backupsDir = path.resolve(getAutoSnapshotsDir(dbFilePath));
  const candidatePath = path.resolve(backupsDir, fileName);
  const relative = path.relative(backupsDir, candidatePath);

  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid snapshot file path.');
  }

  return candidatePath;
}

/**
 * Lists saved pre-migration auto-snapshots ordered newest-first.
 */
export function listAutoSnapshots(dbFilePath?: string): AutoSnapshotMetadata[] {
  const backupsDir = getAutoSnapshotsDir(dbFilePath);
  if (!fs.existsSync(backupsDir)) {
    return [];
  }

  let entries: string[];
  try {
    entries = fs.readdirSync(backupsDir);
  } catch {
    return [];
  }

  const snapshots: AutoSnapshotMetadata[] = [];

  for (const name of entries) {
    const match = name.match(AUTO_SNAPSHOT_FILENAME_REGEX);
    if (!match) continue;

    const fullPath = path.join(backupsDir, name);
    try {
      const stat = fs.lstatSync(fullPath);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;

      const parsedIso = parseTimestampFromFilename(match[2]);
      snapshots.push({
        fileName: name,
        appVersion: match[1] || null,
        sizeBytes: stat.size,
        createdAt: parsedIso || stat.mtime.toISOString(),
      });
    } catch {
      // Skip unreadable or concurrently deleted files
    }
  }

  return snapshots.sort((a, b) => {
    const timeCmp = b.createdAt.localeCompare(a.createdAt);
    if (timeCmp !== 0) return timeCmp;
    return b.fileName.localeCompare(a.fileName);
  });
}

/**
 * Prunes older pre-migration auto-snapshots beyond `maxRetained` (default: 5).
 * Returns the list of pruned filenames.
 */
export function pruneAutoSnapshots(options?: {
  dbFilePath?: string;
  maxRetained?: number;
}): string[] {
  const maxRetained = Math.max(1, Math.floor(options?.maxRetained ?? DEFAULT_AUTO_SNAPSHOT_RETENTION));
  const all = listAutoSnapshots(options?.dbFilePath);
  if (all.length <= maxRetained) {
    return [];
  }

  const toDelete = all.slice(maxRetained);
  const deleted: string[] = [];

  for (const item of toDelete) {
    try {
      const targetPath = resolveAutoSnapshotFilePath(item.fileName, options?.dbFilePath);
      fs.unlinkSync(targetPath);
      deleted.push(item.fileName);
    } catch {
      // Ignore individual delete races
    }
  }

  return deleted;
}

/**
 * Generates a consistent binary SQLite backup of `sourceDbPath` via `VACUUM INTO`
 * with `0600` permissions and enforces the bounded retention cap.
 */
export function createPreMigrationSnapshot(options?: {
  dbFilePath?: string;
  appVersion?: string;
  date?: Date;
  maxRetained?: number;
}): AutoSnapshotMetadata {
  const sourceDbPath = path.resolve(options?.dbFilePath || getDatabasePath());
  if (!fs.existsSync(sourceDbPath)) {
    throw new Error(`Cannot snapshot missing SQLite database at ${sourceDbPath}`);
  }

  const backupsDir = getAutoSnapshotsDir(sourceDbPath);
  ensureBackupsDir(backupsDir);

  const now = options?.date ?? new Date();
  let collisionIndex = 0;
  let fileName = buildPreMigrationSnapshotFilename({
    appVersion: options?.appVersion,
    date: now,
    collisionIndex,
  });
  let destPath = path.join(backupsDir, fileName);

  while (fs.existsSync(destPath)) {
    collisionIndex += 1;
    fileName = buildPreMigrationSnapshotFilename({
      appVersion: options?.appVersion,
      date: now,
      collisionIndex,
    });
    destPath = path.join(backupsDir, fileName);
  }

  const sourceConn = new Database(sourceDbPath, {
    readonly: true,
    fileMustExist: true,
    timeout: 10000,
  });

  try {
    sourceConn.prepare('VACUUM INTO ?').run(destPath);
  } catch (err) {
    try {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  } finally {
    sourceConn.close();
  }

  try {
    fs.chmodSync(destPath, 0o600);
  } catch {
    // Ignore chmod failures on non-POSIX volumes
  }

  const stat = fs.statSync(destPath);
  const match = fileName.match(AUTO_SNAPSHOT_FILENAME_REGEX);
  const createdAt = (match && parseTimestampFromFilename(match[2])) || now.toISOString();

  pruneAutoSnapshots({
    dbFilePath: sourceDbPath,
    maxRetained: options?.maxRetained ?? DEFAULT_AUTO_SNAPSHOT_RETENTION,
  });

  return {
    fileName,
    appVersion: match?.[1] || null,
    sizeBytes: stat.size,
    createdAt,
  };
}

/**
 * Deletes a single saved pre-migration auto-snapshot by filename.
 */
export function deleteAutoSnapshot(fileName: string, dbFilePath?: string): boolean {
  const targetPath = resolveAutoSnapshotFilePath(fileName, dbFilePath);
  if (!fs.existsSync(targetPath)) {
    return false;
  }
  const stat = fs.lstatSync(targetPath);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error('Invalid snapshot file.');
  }
  fs.unlinkSync(targetPath);
  return true;
}