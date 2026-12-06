export interface BackupScopes {
  settings: boolean;
  secrets: boolean;
  flights: boolean;
}

export interface BackupPayload {
  format: 'flightsentry-backup';
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  scopes: BackupScopes;
  settings?: Record<string, unknown>;
  imapAccounts?: Array<Record<string, unknown>>;
  flights?: Array<Record<string, unknown>>;
  priceHistory?: Array<Record<string, unknown>>;
}

export interface BackupImportSummary {
  settingsUpdated: boolean;
  secretsImported: number;
  imapAccountsImported: number;
  flightsImported: number;
  priceHistoryImported: number;
  strippedUnknownFields: number;
  warnings: string[];
}