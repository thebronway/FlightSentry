export type SchemaDriftKind =
  | 'missing_table'
  | 'extra_table'
  | 'column_mismatch'
  | 'foreign_key_mismatch'
  | 'table_sql_mismatch'
  | 'missing_index'
  | 'extra_index'
  | 'index_sql_mismatch';

export interface SchemaDriftReason {
  kind: SchemaDriftKind;
  target: string;
  detail: string;
}

export interface SchemaDriftReport {
  hasDrift: boolean;
  reasons: SchemaDriftReason[];
  referenceTables: string[];
  existingTables: string[];
}

export interface AutoSnapshotMetadata {
  fileName: string;
  appVersion: string | null;
  sizeBytes: number;
  createdAt: string;
}

export interface MigrationFailureRecord {
  targetVersion: string;
  failedAt: string;
  reason: string;
  snapshotFileName: string | null;
}

export interface MigrationExecutionResult {
  status: 'fresh_created' | 'up_to_date' | 'migrated' | 'failed_recovered';
  driftReasons: SchemaDriftReason[];
  snapshotFileName: string | null;
  copiedRowCounts?: Record<string, number>;
  errorMessage?: string;
}