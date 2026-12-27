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
  scheduleAlerts?: Array<Record<string, unknown>>;
}

export interface BackupImportSummary {
  settingsUpdated: boolean;
  secretsImported: number;
  imapAccountsImported: number;
  flightsImported: number;
  priceHistoryImported: number;
  scheduleAlertsImported: number;
  strippedUnknownFields: number;
  warnings: string[];
}

export interface BackupInstanceState {
  hasCustomSettings: boolean;
  customSettingsCount: number;
  configuredSecretsCount: number;
  imapAccountsCount: number;
  flightsCount: number;
  priceHistoryCount: number;
}

export interface BackupOverwriteImpact {
  requiresConfirmation: boolean;
  willOverwriteSettings: boolean;
  customSettingsCount: number;
  willOverwriteSecrets: boolean;
  configuredSecretsCount: number;
  willOverwriteImapAccounts: boolean;
  existingImapAccountsCount: number;
  incomingImapAccountsCount: number;
  willReplaceFlights: boolean;
  existingFlightsCount: number;
  existingPriceHistoryCount: number;
  incomingFlightsCount: number;
}

export type { AutoSnapshotMetadata } from '@/db/migration/types';