import { SETTINGS_SECRET_FIELDS } from '@/services/settings/secretMasking';
import type { BackupInstanceState, BackupOverwriteImpact } from '@/services/backup/types';

const SECRET_FIELD_SET = new Set<string>(SETTINGS_SECRET_FIELDS);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function evaluateBackupOverwriteImpact(
  instanceState: BackupInstanceState,
  rawPayload: Record<string, unknown>
): BackupOverwriteImpact {
  const rawSettings = isPlainObject(rawPayload.settings) ? rawPayload.settings : null;

  let backupHasNonSecretSettings = false;
  let backupHasSecrets = false;

  if (rawSettings) {
    for (const [key, val] of Object.entries(rawSettings)) {
      if (key === 'id' || val === undefined) continue;
      if (SECRET_FIELD_SET.has(key)) {
        if (val === null || (typeof val === 'string' && val.trim().length > 0)) {
          backupHasSecrets = true;
        }
      } else {
        backupHasNonSecretSettings = true;
      }
    }
  }

  const incomingImapAccounts = Array.isArray(rawPayload.imapAccounts)
    ? rawPayload.imapAccounts
    : null;
  const incomingImapAccountsCount = incomingImapAccounts ? incomingImapAccounts.length : 0;

  if (incomingImapAccounts) {
    for (const item of incomingImapAccounts) {
      if (isPlainObject(item) && typeof item.password === 'string' && item.password.trim()) {
        backupHasSecrets = true;
        break;
      }
    }
  }

  const backupIncludesFlightsArray = Array.isArray(rawPayload.flights);
  const incomingFlightsCount = backupIncludesFlightsArray
    ? (rawPayload.flights as unknown[]).length
    : 0;

  const willOverwriteSettings =
    backupHasNonSecretSettings && instanceState.hasCustomSettings;
  const willOverwriteSecrets =
    backupHasSecrets && instanceState.configuredSecretsCount > 0;
  const willOverwriteImapAccounts =
    incomingImapAccountsCount > 0 && instanceState.imapAccountsCount > 0;
  const willReplaceFlights =
    backupIncludesFlightsArray && instanceState.flightsCount > 0;

  const requiresConfirmation =
    willOverwriteSettings ||
    willOverwriteSecrets ||
    willOverwriteImapAccounts ||
    willReplaceFlights;

  return {
    requiresConfirmation,
    willOverwriteSettings,
    customSettingsCount: instanceState.customSettingsCount,
    willOverwriteSecrets,
    configuredSecretsCount: instanceState.configuredSecretsCount,
    willOverwriteImapAccounts,
    existingImapAccountsCount: instanceState.imapAccountsCount,
    incomingImapAccountsCount,
    willReplaceFlights,
    existingFlightsCount: instanceState.flightsCount,
    existingPriceHistoryCount: instanceState.priceHistoryCount,
    incomingFlightsCount,
  };
}