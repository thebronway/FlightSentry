import db from '@/db';
import { settingsDb } from '@/db/settings';
import { SETTINGS_SECRET_FIELDS } from '@/services/settings/secretMasking';
import { normalizeStrategyOrder } from '@/utils/settingsHelpers';
import { BackupInstanceState } from './types';

export { evaluateBackupOverwriteImpact } from '@/utils/backupImpact';

const FACTORY_DEFAULT_PREFERENCES: Record<string, unknown> = {
  dataSourceStrategy: 'serpapi,searchapi,openfarescraper',
  notificationsEnabled: 1,
  smtpHost: null,
  smtpPort: null,
  smtpUser: null,
  smtpFrom: null,
  smtpTo: null,
  scheduleFarOut: 48,
  scheduleStandard: 24,
  scheduleFinalStretch: 12,
  checkStartTime: '06:00',
  minDropDollar: 15,
  minDropPercent: 5,
  currency: 'USD',
  minIncreaseDollar: 50,
  minIncreasePercent: 10,
  fallbackStrategyMode: 'sequential-query',
  meteredFlexMultiCreditEnabled: 0,
  serpApiEnabled: 0,
  searchApiEnabled: 0,
  openfareScraperEnabled: 0,
  openfareScraperPrioritizeFirst: 1,
  openfareScraperUrl: null,
  serpApiQuota: 100,
  searchApiQuota: 100,
  serpApiQuotaMode: 'monthly',
  searchApiQuotaMode: 'monthly',
  serpApiUsed: 0,
  searchApiUsed: 0,
  openfareScraperUsed: 0,
  serpApiPaused: 0,
  searchApiPaused: 0,
  openfareScraperPaused: 0,
  discordEnabled: 0,
  slackEnabled: 0,
  genericWebhookEnabled: 0,
  smtpEnabled: 0,
  serpApiResetDay: 1,
  searchApiResetDay: 1,
  pointsCurrencies: '[]',
  globalPause: 0,
  defaultCabinClass: 'economy',
  defaultFareTier: 'Standard',
  defaultPassengers: 1,
  defaultCarryOnBags: 0,
  defaultCheckedBags: 0,
  defaultEstimateStandardWithBag: 1,
  defaultNoRedeye: 0,
  defaultMaxStops: null,
  defaultIncludedAirlines: null,
  defaultExcludedAirlines: null,
  maxStoredItineraries: 12,
  carrierDiversityEnabled: 1,
  defaultMaxLayoverMinutes: null,
  defaultExcludedConnectingAirports: null,
  defaultMaxTotalDurationMinutes: null,
  githubSyncEnabled: 1,
  pastFlightRetentionDays: null,
  emailScannerEnabled: 0,
  emailScannerPollIntervalMinutes: 15,
  emailScannerNotifyEnabled: 1,
  appBaseUrl: null,
  timeFormat: '12h',
  autoOpenHistoryOnAddAutomated: 1,
  autoOpenHistoryOnAddManual: 1,
};

function normalizeEmpty(val: unknown): unknown {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? null : trimmed;
  }
  return val;
}

export function inspectInstanceCustomization(): BackupInstanceState {
  const settings = settingsDb.get();
  let customSettingsCount = 0;

  if (settings) {
    const record = settings as unknown as Record<string, unknown>;
    for (const [key, defaultVal] of Object.entries(FACTORY_DEFAULT_PREFERENCES)) {
      const rawCurrent = record[key];
      if (key === 'dataSourceStrategy') {
        if (normalizeStrategyOrder(String(rawCurrent || '')) !== defaultVal) {
          customSettingsCount += 1;
        }
        continue;
      }
      if (key === 'pointsCurrencies') {
        try {
          const parsed = JSON.parse(String(rawCurrent || '[]'));
          if (Array.isArray(parsed) && parsed.length > 0) {
            customSettingsCount += 1;
          }
        } catch {
          customSettingsCount += 1;
        }
        continue;
      }
      if (normalizeEmpty(rawCurrent) !== normalizeEmpty(defaultVal)) {
        customSettingsCount += 1;
      }
    }
  }

  let configuredSecretsCount = 0;
  if (settings) {
    for (const field of SETTINGS_SECRET_FIELDS) {
      const val = settings[field];
      if (typeof val === 'string' && val.trim().length > 0) {
        configuredSecretsCount += 1;
      }
    }
  }

  const imapRow = db
    .prepare('SELECT COUNT(*) as c FROM imap_accounts')
    .get() as { c: number } | undefined;
  const flightsRow = db
    .prepare('SELECT COUNT(*) as c FROM flights')
    .get() as { c: number } | undefined;
  const historyRow = db
    .prepare('SELECT COUNT(*) as c FROM price_history')
    .get() as { c: number } | undefined;

  return {
    hasCustomSettings: customSettingsCount > 0,
    customSettingsCount,
    configuredSecretsCount,
    imapAccountsCount: imapRow?.c ?? 0,
    flightsCount: flightsRow?.c ?? 0,
    priceHistoryCount: historyRow?.c ?? 0,
  };
}