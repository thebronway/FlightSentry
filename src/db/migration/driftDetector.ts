import Database from 'better-sqlite3';
import { schema as defaultGreenfieldSchema } from '../schema';
import { SchemaDriftReason, SchemaDriftReport } from './types';

interface TableInfoRow {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface ForeignKeyRow {
  id: number;
  seq: number;
  table: string;
  from: string;
  to: string;
  on_update: string;
  on_delete: string;
  match: string;
}

interface SqliteMasterRow {
  type: 'table' | 'index';
  name: string;
  tbl_name: string;
  sql: string | null;
}

interface ExtractedSchemaModel {
  tables: Map<
    string,
    {
      normalizedSql: string;
      columnsSig: string;
      foreignKeysSig: string;
    }
  >;
  indexes: Map<
    string,
    {
      tableName: string;
      normalizedSql: string;
    }
  >;
}

/**
 * Strips SQL comments and collapses whitespace outside single/double-quoted literals
 * while normalizing `IF NOT EXISTS` and unquoted identifier casing so semantically
 * identical DDL compares deterministically across SQLite builds.
 */
export function normalizeDdlSql(rawSql: string | null | undefined): string {
  if (!rawSql) return '';

  // Remove `--` line comments and `/* ... */` block comments outside string literals
  let stripped = '';
  let i = 0;
  const len = rawSql.length;

  while (i < len) {
    const ch = rawSql[i];

    // Preserve single-quoted or double-quoted literals verbatim
    if (ch === "'" || ch === '"') {
      const quote = ch;
      stripped += ch;
      i += 1;
      while (i < len) {
        const cur = rawSql[i];
        stripped += cur;
        if (cur === quote) {
          if (i + 1 < len && rawSql[i + 1] === quote) {
            stripped += rawSql[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Line comment
    if (ch === '-' && i + 1 < len && rawSql[i + 1] === '-') {
      i += 2;
      while (i < len && rawSql[i] !== '\n') {
        i += 1;
      }
      stripped += ' ';
      continue;
    }

    // Block comment
    if (ch === '/' && i + 1 < len && rawSql[i + 1] === '*') {
      i += 2;
      while (i + 1 < len && !(rawSql[i] === '*' && rawSql[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      stripped += ' ';
      continue;
    }

    stripped += ch;
    i += 1;
  }

  // Collapse whitespace and normalize spacing around punctuation outside string literals
  let out = '';
  let j = 0;
  while (j < stripped.length) {
    const ch = stripped[j];
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ch;
      j += 1;
      while (j < stripped.length) {
        const cur = stripped[j];
        out += cur;
        if (cur === quote) {
          if (j + 1 < stripped.length && stripped[j + 1] === quote) {
            out += stripped[j + 1];
            j += 2;
            continue;
          }
          j += 1;
          break;
        }
        j += 1;
      }
      continue;
    }

    if (/\s/.test(ch)) {
      if (out.length > 0 && !out.endsWith(' ')) {
        out += ' ';
      }
      j += 1;
      continue;
    }

    out += ch.toLowerCase();
    j += 1;
  }

  return out
    .trim()
    .replace(/;+$/, '')
    .replace(/\bcreate\s+table\s+if\s+not\s+exists\b/g, 'create table')
    .replace(/\bcreate\s+unique\s+index\s+if\s+not\s+exists\b/g, 'create unique index')
    .replace(/\bcreate\s+index\s+if\s+not\s+exists\b/g, 'create index')
    .replace(/\s*([(),=])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function quoteIdentifier(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function buildColumnsSignature(conn: InstanceType<typeof Database>, tableName: string): string {
  const cols = conn
    .prepare(`PRAGMA table_info(${quoteIdentifier(tableName)})`)
    .all() as TableInfoRow[];

  return cols
    .map((col) => {
      const normType = (col.type || '').trim().toUpperCase();
      const normDefault =
        col.dflt_value === null || col.dflt_value === undefined
          ? 'NULL'
          : normalizeDdlSql(String(col.dflt_value));
      return `${col.name}|${normType}|nn=${col.notnull}|dflt=${normDefault}|pk=${col.pk}`;
    })
    .join(';');
}

function buildForeignKeysSignature(conn: InstanceType<typeof Database>, tableName: string): string {
  const fks = conn
    .prepare(`PRAGMA foreign_key_list(${quoteIdentifier(tableName)})`)
    .all() as ForeignKeyRow[];

  return fks
    .map((fk) => {
      const targetTable = (fk.table || '').trim().toLowerCase();
      const fromCol = (fk.from || '').trim();
      const toCol = (fk.to || '').trim();
      const onUpdate = (fk.on_update || 'NO ACTION').trim().toUpperCase();
      const onDelete = (fk.on_delete || 'NO ACTION').trim().toUpperCase();
      return `${fromCol}->${targetTable}(${toCol})|upd=${onUpdate}|del=${onDelete}`;
    })
    .sort()
    .join(';');
}

function extractSchemaModel(conn: InstanceType<typeof Database>): ExtractedSchemaModel {
  const masterRows = conn
    .prepare(`
      SELECT type, name, tbl_name, sql
      FROM sqlite_master
      WHERE type IN ('table', 'index')
        AND name NOT LIKE 'sqlite_%'
      ORDER BY type ASC, name ASC
    `)
    .all() as SqliteMasterRow[];

  const tables: ExtractedSchemaModel['tables'] = new Map();
  const indexes: ExtractedSchemaModel['indexes'] = new Map();

  for (const row of masterRows) {
    if (row.type === 'table') {
      tables.set(row.name, {
        normalizedSql: normalizeDdlSql(row.sql),
        columnsSig: buildColumnsSignature(conn, row.name),
        foreignKeysSig: buildForeignKeysSignature(conn, row.name),
      });
    } else if (row.type === 'index' && row.sql) {
      // Auto-indexes created implicitly for UNIQUE / PRIMARY KEY constraints have `sql IS NULL`
      indexes.set(row.name, {
        tableName: row.tbl_name,
        normalizedSql: normalizeDdlSql(row.sql),
      });
    }
  }

  return { tables, indexes };
}

/**
 * Compares an open SQLite database connection against an ephemeral `:memory:`
 * reference database built from `targetSchemaSql` (defaults to `src/db/schema.ts`).
 */
export function detectSchemaDriftOnConnection(
  existingConn: InstanceType<typeof Database>,
  targetSchemaSql: string = defaultGreenfieldSchema
): SchemaDriftReport {
  const refConn = new Database(':memory:');
  try {
    refConn.pragma('foreign_keys = ON');
    refConn.exec(targetSchemaSql);

    const refModel = extractSchemaModel(refConn);
    const existingModel = extractSchemaModel(existingConn);
    const reasons: SchemaDriftReason[] = [];

    const referenceTables = Array.from(refModel.tables.keys()).sort();
    const existingTables = Array.from(existingModel.tables.keys()).sort();

    // 1. Missing or modified tables
    for (const [tableName, refTable] of Array.from(refModel.tables.entries())) {
      const existingTable = existingModel.tables.get(tableName);
      if (!existingTable) {
        reasons.push({
          kind: 'missing_table',
          target: tableName,
          detail: `Table "${tableName}" is missing from existing database.`,
        });
        continue;
      }

      if (refTable.columnsSig !== existingTable.columnsSig) {
        reasons.push({
          kind: 'column_mismatch',
          target: tableName,
          detail: `Column definitions (PRAGMA table_info) differ on table "${tableName}".`,
        });
      }

      if (refTable.foreignKeysSig !== existingTable.foreignKeysSig) {
        reasons.push({
          kind: 'foreign_key_mismatch',
          target: tableName,
          detail: `Foreign key definitions differ on table "${tableName}".`,
        });
      }

      if (refTable.normalizedSql !== existingTable.normalizedSql) {
        reasons.push({
          kind: 'table_sql_mismatch',
          target: tableName,
          detail: `CREATE TABLE definition or CHECK constraints differ on table "${tableName}".`,
        });
      }
    }

    // 2. Retired / extra user tables present on disk
    for (const tableName of Array.from(existingModel.tables.keys())) {
      if (!refModel.tables.has(tableName)) {
        reasons.push({
          kind: 'extra_table',
          target: tableName,
          detail: `Retired or unrecognized table "${tableName}" exists on disk.`,
        });
      }
    }

    // 3. Missing or modified explicit indexes
    for (const [indexName, refIndex] of Array.from(refModel.indexes.entries())) {
      const existingIndex = existingModel.indexes.get(indexName);
      if (!existingIndex) {
        reasons.push({
          kind: 'missing_index',
          target: indexName,
          detail: `Index "${indexName}" on "${refIndex.tableName}" is missing.`,
        });
        continue;
      }

      if (refIndex.normalizedSql !== existingIndex.normalizedSql) {
        reasons.push({
          kind: 'index_sql_mismatch',
          target: indexName,
          detail: `CREATE INDEX definition differs for "${indexName}".`,
        });
      }
    }

    // 4. Retired / extra explicit indexes present on disk
    for (const [indexName, existingIndex] of Array.from(existingModel.indexes.entries())) {
      if (!refModel.indexes.has(indexName)) {
        reasons.push({
          kind: 'extra_index',
          target: indexName,
          detail: `Retired or extra index "${indexName}" on "${existingIndex.tableName}" exists on disk.`,
        });
      }
    }

    return {
      hasDrift: reasons.length > 0,
      reasons,
      referenceTables,
      existingTables,
    };
  } finally {
    refConn.close();
  }
}

/**
 * Opens an on-disk SQLite database read-only, evaluates structural drift against
 * `targetSchemaSql`, and closes the handle immediately so no locks remain open.
 */
export function detectSchemaDriftForFile(
  dbFilePath: string,
  targetSchemaSql: string = defaultGreenfieldSchema
): SchemaDriftReport {
  const conn = new Database(dbFilePath, { readonly: true, fileMustExist: true, timeout: 10000 });
  try {
    return detectSchemaDriftOnConnection(conn, targetSchemaSql);
  } finally {
    conn.close();
  }
}