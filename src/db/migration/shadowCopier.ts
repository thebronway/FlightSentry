import fs from 'fs';
import Database from 'better-sqlite3';
import { schema as defaultGreenfieldSchema } from '../schema';
import { TABLE_ROW_NORMALIZERS } from './rowNormalizers';

/**
 * Persistent domain and security tables copied in strict foreign-key dependency order.
 * Ephemeral runtime lock/window tables (`flight_check_leases`, `imap_scan_locks`,
 * `auth_webauthn_challenges`, `api_key_rate_limits`, `search_telemetry`) are
 * intentionally initialized empty from `schema.ts` so stale PIDs or sliding windows
 * never carry over across container upgrades.
 */
export const PERSISTENT_MIGRATION_TABLES: readonly string[] = [
  'settings',
  'flights',
  'price_history',
  'flight_schedule_baselines',
  'flight_schedule_alerts',
  'imap_accounts',
  'inbox_emails',
  'inbox_actions',
  'email_seen_messages',
  'email_scan_logs',
  'release_sync_state',
  'alert_state',
  'auth_config',
  'auth_sessions',
  'auth_passkeys',
  'auth_login_attempts',
  'api_keys',
  'api_request_logs',
  'datasource_logs',
] as const;

/**
 * Tables renamed between releases: new name -> name in older databases. When the new table
 * is not on disk yet, its rows are copied from the old one, which the shadow rebuild then drops.
 */
export const RENAMED_MIGRATION_TABLES: Readonly<Record<string, string>> = {
  inbox_emails: 'email_queue', // v1.1.15: the Email Queue became the Inbox
};

/** The table in the legacy database to copy into `tableName`, or null when there is none. */
export function resolveLegacySourceTable(tableName: string, legacyTables: Set<string>): string | null {
  if (legacyTables.has(tableName)) return tableName;
  const previousName = RENAMED_MIGRATION_TABLES[tableName];
  return previousName && legacyTables.has(previousName) ? previousName : null;
}

interface PragmaColumnInfo {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface PragmaForeignKeyInfo {
  id: number;
  seq: number;
  table: string;
  from: string;
  to: string;
  on_update: string;
  on_delete: string;
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function getExistingTablesInSchema(
  conn: InstanceType<typeof Database>,
  schemaAlias: 'main' | 'legacy_db'
): Set<string> {
  const rows = conn
    .prepare(
      `SELECT name FROM ${schemaAlias}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
    )
    .all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function getTableColumnsInfo(
  conn: InstanceType<typeof Database>,
  schemaAlias: 'main' | 'legacy_db',
  tableName: string
): Map<string, PragmaColumnInfo> {
  const rows = conn
    .prepare(`PRAGMA ${schemaAlias}.table_info(${quoteIdent(tableName)})`)
    .all() as PragmaColumnInfo[];
  const map = new Map<string, PragmaColumnInfo>();
  for (const r of rows) {
    map.set(r.name, r);
  }
  return map;
}

function getTargetForeignKeys(
  conn: InstanceType<typeof Database>,
  tableName: string
): PragmaForeignKeyInfo[] {
  return conn
    .prepare(`PRAGMA main.foreign_key_list(${quoteIdent(tableName)})`)
    .all() as PragmaForeignKeyInfo[];
}

function seedMissingSingletonRows(conn: InstanceType<typeof Database>): void {
  const mainTables = getExistingTablesInSchema(conn, 'main');
  const now = new Date().toISOString();
  const initialTz =
    process.env.TZ && process.env.TZ.trim() ? process.env.TZ.trim() : 'UTC';

  if (mainTables.has('settings')) {
    const settingsCols = getTableColumnsInfo(conn, 'main', 'settings');
    if (
      settingsCols.has('id') &&
      settingsCols.has('timezone') &&
      settingsCols.has('serpApiResetDate') &&
      settingsCols.has('searchApiResetDate')
    ) {
      conn
        .prepare(`
          INSERT OR IGNORE INTO main.settings (
            id, timezone, serpApiResetDate, searchApiResetDate
          ) VALUES (
            1, @timezone, date('now', 'start of month', '+1 month'), date('now', 'start of month', '+1 month')
          )
        `)
        .run({ timezone: initialTz });
    }
  }

  if (mainTables.has('auth_config')) {
    const authCols = getTableColumnsInfo(conn, 'main', 'auth_config');
    if (authCols.has('id') && authCols.has('updatedAt')) {
      conn
        .prepare(`
          INSERT OR IGNORE INTO main.auth_config (id, updatedAt)
          VALUES (1, @now)
        `)
        .run({ now });
    }
  }

  if (mainTables.has('release_sync_state')) {
    const syncCols = getTableColumnsInfo(conn, 'main', 'release_sync_state');
    if (syncCols.has('id')) {
      conn.prepare('INSERT OR IGNORE INTO main.release_sync_state (id) VALUES (1)').run();
    }
  }
}

function syncAutoincrementSequences(conn: InstanceType<typeof Database>): void {
  const hasSeqTable = conn
    .prepare("SELECT 1 FROM main.sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'")
    .get();
  if (!hasSeqTable) return;

  const autoIncTables = conn
    .prepare(`
      SELECT name FROM main.sqlite_master
      WHERE type = 'table' AND sql LIKE '%AUTOINCREMENT%'
    `)
    .all() as Array<{ name: string }>;

  for (const { name } of autoIncTables) {
    const cols = getTableColumnsInfo(conn, 'main', name);
    const pkCol = Array.from(cols.values()).find((c) => c.pk === 1);
    if (!pkCol) continue;

    const maxRow = conn
      .prepare(`SELECT MAX(${quoteIdent(pkCol.name)}) AS maxId FROM main.${quoteIdent(name)}`)
      .get() as { maxId: number | null } | undefined;

    const maxId = typeof maxRow?.maxId === 'number' && maxRow.maxId > 0 ? maxRow.maxId : 0;
    conn.prepare('DELETE FROM main.sqlite_sequence WHERE name = ?').run(name);
    if (maxId > 0) {
      conn
        .prepare('INSERT INTO main.sqlite_sequence (name, seq) VALUES (?, ?)')
        .run(name, maxId);
    }
  }
}

export interface ShadowCopyOptions {
  sourceDbPath: string;
  shadowDbPath: string;
  targetSchemaSql?: string;
}

/**
 * Builds a fresh shadow SQLite database at `shadowDbPath` from `targetSchemaSql`,
 * attaches `sourceDbPath`, and copies all persistent tables via column intersection
 * and declarative row normalizers inside a single atomic transaction.
 */
export function buildPopulatedShadowDatabase(
  options: ShadowCopyOptions
): Record<string, number> {
  const {
    sourceDbPath,
    shadowDbPath,
    targetSchemaSql = defaultGreenfieldSchema,
  } = options;

  // Remove any leftover partial shadow artifacts before creating fresh
  for (const suffix of ['', '-wal', '-shm']) {
    const artifact = `${shadowDbPath}${suffix}`;
    if (fs.existsSync(artifact)) {
      fs.unlinkSync(artifact);
    }
  }

  const shadowConn = new Database(shadowDbPath, { fileMustExist: false, timeout: 10000 });
  try {
    try {
      fs.chmodSync(shadowDbPath, 0o600);
    } catch {
      // Ignore chmod failures on non-POSIX volumes
    }

    shadowConn.pragma('journal_mode = DELETE');
    shadowConn.pragma('foreign_keys = ON');
    shadowConn.exec(targetSchemaSql);

    shadowConn.prepare('ATTACH DATABASE ? AS legacy_db').run(sourceDbPath);

    const copiedCounts: Record<string, number> = {};

    try {
      const mainTables = getExistingTablesInSchema(shadowConn, 'main');
      const legacyTables = getExistingTablesInSchema(shadowConn, 'legacy_db');

      // Ordered copy list: known persistent tables in FK dependency order first,
      // followed by any future persistent tables added to schema.ts
      const ephemeralSkipSet = new Set([
        'flight_check_leases',
        'imap_scan_locks',
        'auth_webauthn_challenges',
        'api_key_rate_limits',
        'search_telemetry',
      ]);

      const orderedTables: string[] = [];
      for (const tbl of PERSISTENT_MIGRATION_TABLES) {
        if (mainTables.has(tbl)) {
          orderedTables.push(tbl);
        }
      }
      for (const tbl of Array.from(mainTables)) {
        if (!orderedTables.includes(tbl) && !ephemeralSkipSet.has(tbl)) {
          orderedTables.push(tbl);
        }
      }

      // Cache parent primary keys so orphaned legacy FK pointers (if legacy DB ever had
      // foreign_keys OFF) are safely nulled or skipped without breaking FK integrity
      const existingParentKeys = new Map<string, Set<string | number>>();
      const getParentKeySet = (parentTable: string, parentCol: string): Set<string | number> => {
        const cacheKey = `${parentTable}.${parentCol}`;
        let set = existingParentKeys.get(cacheKey);
        if (!set) {
          const rows = shadowConn
            .prepare(`SELECT ${quoteIdent(parentCol)} AS k FROM main.${quoteIdent(parentTable)}`)
            .all() as Array<{ k: string | number }>;
          set = new Set(rows.map((r) => r.k));
          existingParentKeys.set(cacheKey, set);
        }
        return set;
      };

      const copyTx = shadowConn.transaction(() => {
        for (const tableName of orderedTables) {
          const sourceTable = resolveLegacySourceTable(tableName, legacyTables);
          if (!sourceTable) {
            copiedCounts[tableName] = 0;
            continue;
          }

          const targetCols = getTableColumnsInfo(shadowConn, 'main', tableName);
          const legacyCols = getTableColumnsInfo(shadowConn, 'legacy_db', sourceTable);

          const sharedCols = Array.from(targetCols.keys()).filter((col) => legacyCols.has(col));
          if (sharedCols.length === 0) {
            copiedCounts[tableName] = 0;
            continue;
          }

          const selectSql = `SELECT ${sharedCols.map(quoteIdent).join(', ')} FROM legacy_db.${quoteIdent(sourceTable)}`;
          const legacyRows = shadowConn.prepare(selectSql).all() as Array<Record<string, unknown>>;

          if (legacyRows.length === 0) {
            copiedCounts[tableName] = 0;
            continue;
          }

          const normalizer = TABLE_ROW_NORMALIZERS[tableName];
          const foreignKeys = getTargetForeignKeys(shadowConn, tableName);
          let tableCopiedCount = 0;

          // Cache prepared INSERT statements keyed by exact active column list
          const stmtCache = new Map<string, Database.Statement>();

          for (const rawRow of legacyRows) {
            const normalizedRow = normalizer ? normalizer(rawRow) : { ...rawRow };

            // Enforce FK referential integrity against already-copied parent tables
            let skipOrphanedCascadeRow = false;
            for (const fk of foreignKeys) {
              const fkVal = normalizedRow[fk.from];
              if (fkVal === null || fkVal === undefined) continue;

              const validParents = getParentKeySet(fk.table, fk.to);
              if (!validParents.has(fkVal as string | number)) {
                const colMeta = targetCols.get(fk.from);
                const onDelete = (fk.on_delete || '').toUpperCase();
                if (onDelete === 'SET NULL' || (colMeta && colMeta.notnull === 0)) {
                  normalizedRow[fk.from] = null;
                } else {
                  skipOrphanedCascadeRow = true;
                  break;
                }
              }
            }

            if (skipOrphanedCascadeRow) {
              continue;
            }

            // Omit columns whose value is NULL/undefined WHEN the target column is
            // `NOT NULL` and defines a `DEFAULT` in `schema.ts`, letting SQLite apply
            // the canonical `schema.ts` default value cleanly.
            const insertCols: string[] = [];
            const bindParams: Record<string, unknown> = {};
            const legacyHasCol = (c: string) => legacyCols.has(c);

            for (const [colName, meta] of Array.from(targetCols.entries())) {
              const val = normalizedRow[colName];

              // If a newly added column was not backfilled by a row normalizer, omit it
              // so SQLite applies its canonical `schema.ts` DEFAULT (or NULL).
              if (!legacyHasCol(colName) && val === undefined) {
                continue;
              }

              if (
                (val === null || val === undefined) &&
                meta.notnull === 1 &&
                meta.dflt_value !== null
              ) {
                continue;
              }

              insertCols.push(colName);
              bindParams[colName] = val === undefined ? null : val;
            }

            if (insertCols.length === 0) {
              continue;
            }

            const cacheKey = insertCols.join('|');
            let stmt = stmtCache.get(cacheKey);
            if (!stmt) {
              const colListSql = insertCols.map(quoteIdent).join(', ');
              const paramListSql = insertCols.map((c) => `@${c}`).join(', ');
              stmt = shadowConn.prepare(
                `INSERT INTO main.${quoteIdent(tableName)} (${colListSql}) VALUES (${paramListSql})`
              );
              stmtCache.set(cacheKey, stmt);
            }

            stmt.run(bindParams);
            tableCopiedCount += 1;
          }

          copiedCounts[tableName] = tableCopiedCount;
        }

        seedMissingSingletonRows(shadowConn);
        syncAutoincrementSequences(shadowConn);
      });

      copyTx();
    } finally {
      shadowConn.prepare('DETACH DATABASE legacy_db').run();
    }

    return copiedCounts;
  } catch (err) {
    try {
      shadowConn.close();
    } catch {
      // Ignore close error on failure
    }
    for (const suffix of ['', '-wal', '-shm']) {
      const artifact = `${shadowDbPath}${suffix}`;
      try {
        if (fs.existsSync(artifact)) fs.unlinkSync(artifact);
      } catch {
        // Ignore cleanup errors
      }
    }
    throw err;
  } finally {
    if (shadowConn.open) {
      shadowConn.close();
    }
  }
}