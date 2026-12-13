import fs from 'fs';
import path from 'path';
import { ensureParentDir } from '@/utils/dataDir';

export const DEFAULT_LOCK_FILENAME = '.db_migration.lock';
const DEFAULT_WAIT_TIMEOUT_MS = 60_000;
const DEFAULT_STALE_LOCK_MS = 120_000;
const DEFAULT_POLL_INTERVAL_MS = 75;

interface LockFilePayload {
  pid: number;
  createdAtMs: number;
}

const sleepBuffer = new SharedArrayBuffer(4);
const sleepArray = new Int32Array(sleepBuffer);

/**
 * Blocks the current thread cleanly for `ms` milliseconds without busy-spinning CPU.
 */
export function sleepSync(ms: number): void {
  const duration = Math.max(1, Math.floor(ms));
  Atomics.wait(sleepArray, 0, 0, duration);
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: any) {
    // EPERM means the process exists under a different UID; ESRCH means it does not exist
    return err?.code === 'EPERM';
  }
}

function parseLockFile(lockPath: string): LockFilePayload | null {
  try {
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LockFilePayload>;
    if (
      typeof parsed.pid === 'number' &&
      Number.isInteger(parsed.pid) &&
      typeof parsed.createdAtMs === 'number' &&
      Number.isFinite(parsed.createdAtMs)
    ) {
      return { pid: parsed.pid, createdAtMs: parsed.createdAtMs };
    }
    return null;
  } catch {
    return null;
  }
}

function isLockStale(lockPath: string, staleLockMs: number): boolean {
  const now = Date.now();
  const payload = parseLockFile(lockPath);

  if (payload) {
    if (!isProcessAlive(payload.pid)) {
      return true;
    }
    if (now - payload.createdAtMs > staleLockMs) {
      return true;
    }
    return false;
  }

  // If the file is empty or unreadable (e.g., mid-write by sibling process), check mtime age
  try {
    const stat = fs.statSync(lockPath);
    return now - stat.mtimeMs > Math.min(staleLockMs, 5_000);
  } catch {
    return false;
  }
}

export interface MigrationLockOptions {
  lockFilePath?: string;
  waitTimeoutMs?: number;
  staleLockMs?: number;
  pollIntervalMs?: number;
}

export function resolveMigrationLockPath(dbFilePath: string): string {
  return path.join(path.dirname(path.resolve(dbFilePath)), DEFAULT_LOCK_FILENAME);
}

/**
 * Coordinates exclusive cross-process execution (`server.js` vs. `dist/worker.cjs`)
 * via an atomic `wx` (`O_CREAT | O_EXCL`) lock file with `0600` permissions.
 */
export function withDatabaseMigrationLock<T>(
  dbFilePath: string,
  fn: () => T,
  options?: MigrationLockOptions
): T {
  const lockPath = options?.lockFilePath ?? resolveMigrationLockPath(dbFilePath);
  const waitTimeoutMs = options?.waitTimeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS;
  const staleLockMs = options?.staleLockMs ?? DEFAULT_STALE_LOCK_MS;
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  ensureParentDir(lockPath);

  const deadlineMs = Date.now() + waitTimeoutMs;
  let acquiredFd: number | null = null;

  while (acquiredFd === null) {
    try {
      const fd = fs.openSync(lockPath, 'wx', 0o600);
      try {
        fs.fchmodSync(fd, 0o600);
      } catch {
        // Ignore chmod errors on non-POSIX filesystems
      }
      const payload: LockFilePayload = {
        pid: process.pid,
        createdAtMs: Date.now(),
      };
      fs.writeFileSync(fd, JSON.stringify(payload), 'utf8');
      acquiredFd = fd;
      break;
    } catch (err: any) {
      if (err?.code !== 'EEXIST') {
        throw err;
      }

      if (isLockStale(lockPath, staleLockMs)) {
        try {
          fs.unlinkSync(lockPath);
          continue;
        } catch (unlinkErr: any) {
          if (unlinkErr?.code !== 'ENOENT') {
            // Another process may have already cleaned or rotated it; fall through to wait
          }
        }
      }

      if (Date.now() >= deadlineMs) {
        throw new Error(
          `Timed out after ${waitTimeoutMs}ms waiting for SQLite migration lock (${lockPath}).`
        );
      }

      sleepSync(pollIntervalMs);
    }
  }

  try {
    return fn();
  } finally {
    if (acquiredFd !== null) {
      try {
        fs.closeSync(acquiredFd);
      } catch {
        // Ignore close errors
      }
      try {
        // Only unlink if the lock file still belongs to this process
        const current = parseLockFile(lockPath);
        if (!current || current.pid === process.pid) {
          fs.unlinkSync(lockPath);
        }
      } catch {
        // Ignore ENOENT if already removed
      }
    }
  }
}