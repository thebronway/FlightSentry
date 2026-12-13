import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import packageInfo from '../../../package.json';
import { ensureParentDir } from '@/utils/dataDir';
import { schema as defaultGreenfieldSchema } from '../schema';
import { detectSchemaDriftForFile } from './driftDetector';
import { MigrationLockOptions, withDatabaseMigrationLock } from './migrationLock';
import {
  clearMigrationFailure,
  recordMigrationFailure,
} from './migrationState';
import { buildPopulatedShadowDatabase } from './shadowCopier';
import { createPreMigrationSnapshot } from './snapshots';
import { MigrationExecutionResult } from './types';

export interface EnsureMigratedOptions {
  targetSchemaSql?: string;
  appVersion?: string;
  maxRetainedSnapshots?: number;
  lockOptions?: MigrationLockOptions;
  /**
   * Optional test hook executed on `.migrating.db` right before verification
   * to simulate corruption or FK invariant failures in automated tests.
   */
  beforeVerifyHook?: (shadowDbPath: string) => void;
}

export function resolveShadowDatabasePath(dbFilePath: string): string {
  const resolved = path.resolve(dbFilePath);
  const dir = path.dirname(resolved);
  const ext = path.extname(resolved) || '.db';
  const base = path.basename(resolved, ext);
  return path.join(dir, `${base}.migrating${ext}`);
}

function cleanupShadowArtifacts(shadowDbPath: string): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${shadowDbPath}${suffix}`;
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

function checkpointExistingDatabase(dbFilePath: string): void {
  const conn = new Database(dbFilePath, { fileMustExist: true, timeout: 10000 });
  try {
    conn.pragma('busy_timeout = 10000');
    conn.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Non-WAL databases or read-only modes safely ignore checkpoint no-ops
  } finally {
    conn.close();
  }
}

function verifyShadowDatabaseIntegrity(shadowDbPath: string): void {
  const verifyConn = new Database(shadowDbPath, {
    readonly: true,
    fileMustExist: true,
    timeout: 10000,
  });
  try {
    verifyConn.pragma('foreign_keys = ON');

    const fkViolations = verifyConn.pragma('foreign_key_check') as Array<Record<string, unknown>>;
    if (Array.isArray(fkViolations) && fkViolations.length > 0) {
      const sample = fkViolations[0];
      throw new Error(
        `Shadow database foreign_key_check failed (${fkViolations.length} violation(s); first on table "${String(
          sample?.table || 'unknown'
        )}").`
      );
    }

    const integrityRows = verifyConn.pragma('integrity_check') as Array<{
      integrity_check?: string;
    }>;
    const firstResult = integrityRows?.[0]?.integrity_check;
    if (integrityRows.length !== 1 || firstResult !== 'ok') {
      throw new Error(
        `Shadow database integrity_check failed: ${String(firstResult || 'corrupt')}`
      );
    }
  } finally {
    verifyConn.close();
  }
}

/**
 * Inspects `dbFilePath` under an exclusive cross-process lock (`/app/data/.db_migration.lock`).
 * - If the file does not exist yet: clears any stale failure state and returns `fresh_created`.
 * - If the file matches `targetSchemaSql`: clears any stale failure state and returns `up_to_date`.
 * - If structural drift is detected: creates a `0600` pre-migration snapshot in `backups/`,
 *   rebuilds `.migrating.db` via column-intersection copy, verifies `foreign_key_check` and
 *   `integrity_check`, and atomically swaps `.migrating.db` into `dbFilePath`.
 * - Fail-safe: on any error, discards `.migrating.db`, leaves `dbFilePath` untouched,
 *   and writes `.db_migration_error.json` so worker jobs pause and `SystemBanners` alerts the user.
 */
export function ensureDatabaseMigrated(
  dbFilePath: string,
  options?: EnsureMigratedOptions
): MigrationExecutionResult {
  const resolvedDbPath = path.resolve(dbFilePath);
  const targetSchemaSql = options?.targetSchemaSql ?? defaultGreenfieldSchema;
  const appVersion = (options?.appVersion || packageInfo.version || '0.0.0')
    .trim()
    .replace(/^v/i, '');

  ensureParentDir(resolvedDbPath);

  return withDatabaseMigrationLock(
    resolvedDbPath,
    (): MigrationExecutionResult => {
      const shadowDbPath = resolveShadowDatabasePath(resolvedDbPath);
      cleanupShadowArtifacts(shadowDbPath);

      if (!fs.existsSync(resolvedDbPath)) {
        clearMigrationFailure(resolvedDbPath);
        return {
          status: 'fresh_created',
          driftReasons: [],
          snapshotFileName: null,
        };
      }

      // Empty 0-byte placeholder file can be initialized directly by initDb()
      try {
        const stat = fs.statSync(resolvedDbPath);
        if (stat.size === 0) {
          clearMigrationFailure(resolvedDbPath);
          return {
            status: 'fresh_created',
            driftReasons: [],
            snapshotFileName: null,
          };
        }
      } catch {
        // Proceed to drift check
      }

      let snapshotFileName: string | null = null;
      let driftReasons: MigrationExecutionResult['driftReasons'] = [];

      try {
        const driftReport = detectSchemaDriftForFile(resolvedDbPath, targetSchemaSql);
        if (!driftReport.hasDrift) {
          clearMigrationFailure(resolvedDbPath);
          return {
            status: 'up_to_date',
            driftReasons: [],
            snapshotFileName: null,
          };
        }

        driftReasons = driftReport.reasons;
        console.log(
          `[DB Migration] Detected ${driftReasons.length} schema change(s) for v${appVersion}: ${driftReasons
            .map((r) => `${r.kind}(${r.target})`)
            .join(', ')}`
        );

        // 1. Flush and truncate WAL on existing database before snapshotting & copying
        checkpointExistingDatabase(resolvedDbPath);

        // 2. Create consistent binary backup in /app/data/backups/ (0600, bounded retention)
        const snapshot = createPreMigrationSnapshot({
          dbFilePath: resolvedDbPath,
          appVersion,
          maxRetained: options?.maxRetainedSnapshots,
        });
        snapshotFileName = snapshot.fileName;
        console.log(
          `[DB Migration] Created pre-migration safety snapshot: ${snapshot.fileName} (${snapshot.sizeBytes} bytes)`
        );

        // 3. Build shadow database and copy rows across all persistent domain & security tables
        const copiedRowCounts = buildPopulatedShadowDatabase({
          sourceDbPath: resolvedDbPath,
          shadowDbPath,
          targetSchemaSql,
        });

        if (options?.beforeVerifyHook) {
          options.beforeVerifyHook(shadowDbPath);
        }

        // 4. Verify foreign keys and B-tree / page integrity before touching original database
        verifyShadowDatabaseIntegrity(shadowDbPath);

        // 5. Remove old WAL/SHM sidecars (already truncated in step 1) and atomically swap
        for (const sidecar of [`${resolvedDbPath}-wal`, `${resolvedDbPath}-shm`]) {
          try {
            if (fs.existsSync(sidecar)) {
              fs.unlinkSync(sidecar);
            }
          } catch {
            // Ignore ENOENT
          }
        }

        fs.renameSync(shadowDbPath, resolvedDbPath);
        try {
          fs.chmodSync(resolvedDbPath, 0o600);
        } catch {
          // Ignore chmod failures on non-POSIX volumes
        }

        clearMigrationFailure(resolvedDbPath);
        console.log(
          `[DB Migration] Atomic shadow-database migration to v${appVersion} completed cleanly.`
        );

        return {
          status: 'migrated',
          driftReasons,
          snapshotFileName,
          copiedRowCounts,
        };
      } catch (err: any) {
        cleanupShadowArtifacts(shadowDbPath);
        const reason = err?.message || 'Unexpected error during shadow-database migration';
        console.error(
          `[DB Migration] Migration aborted safely — original database left untouched: ${reason}`
        );

        recordMigrationFailure(
          {
            targetVersion: appVersion,
            failedAt: new Date().toISOString(),
            reason,
            snapshotFileName,
          },
          resolvedDbPath
        );

        return {
          status: 'failed_recovered',
          driftReasons,
          snapshotFileName,
          errorMessage: reason,
        };
      }
    },
    options?.lockOptions
  );
}