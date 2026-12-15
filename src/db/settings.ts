import db from './index';
import { Settings } from '../types';
import { decryptIfEncrypted, encryptIfPlaintext } from '../services/crypto';
import { resolveSecretUpdateValue, SETTINGS_SECRET_FIELDS } from '../services/settings/secretMasking';

export const settingsDb = {
  get: (): Settings => {
    const row = db.prepare('SELECT * FROM settings WHERE id = 1').get() as Settings;
    if (!row) return row;
    for (const field of SETTINGS_SECRET_FIELDS) {
      row[field] = decryptIfEncrypted(row[field]);
    }
    return row;
  },
  update: (
    settings: Partial<
      Record<
        Exclude<keyof Settings, 'id' | 'serpApiUsed' | 'searchApiUsed' | 'openfareScraperUsed'>,
        string | number | boolean | null | undefined
      >
    >
  ): void => {
    const WRITABLE_COLUMNS = new Set([
      'serpApiKey', 'searchApiKey', 'dataSourceStrategy', 'fallbackStrategyMode',
      'meteredFlexMultiCreditEnabled', 'roundRobinIndex', 'serpApiEnabled', 'searchApiEnabled', 'openfareScraperEnabled',
      'openfareScraperPrioritizeFirst', 'openfareScraperUrl', 'openfareScraperApiKey',
      'serpApiQuota', 'searchApiQuota', 'serpApiQuotaMode', 'searchApiQuotaMode',
      'serpApiResetDate', 'searchApiResetDate', 'serpApiResetDay', 'searchApiResetDay',
      'serpApiPaused', 'searchApiPaused', 'openfareScraperPaused',
      'notificationsEnabled', 'discordEnabled', 'discordWebhookUrl',
      'slackEnabled', 'slackWebhookUrl', 'genericWebhookEnabled', 'genericWebhookUrl',
      'smtpEnabled', 'smtpHost', 'smtpPort', 'smtpUser', 'smtpPass',
      'smtpFrom', 'smtpTo', 'timezone', 'circuitBreakerUntil', 'scheduleFarOut',
      'scheduleStandard', 'scheduleFinalStretch', 'checkStartTime',
      'minDropDollar', 'minDropPercent', 'currency',
      'minIncreaseDollar', 'minIncreasePercent', 'pointsCurrencies', 'globalPause',
      'defaultCabinClass', 'defaultFareTier', 'defaultPassengers', 'defaultCarryOnBags',
      'defaultCheckedBags', 'defaultEstimateStandardWithBag', 'defaultNoRedeye', 'defaultMaxStops',
      'defaultIncludedAirlines', 'defaultExcludedAirlines', 'maxStoredItineraries',
      'carrierDiversityEnabled', 'defaultMaxLayoverMinutes',
      'defaultExcludedConnectingAirports', 'defaultMaxTotalDurationMinutes',
      'githubSyncEnabled', 'pastFlightRetentionDays', 'emailScannerEnabled',
      'emailScannerPollIntervalMinutes', 'emailScannerNotifyEnabled', 'appBaseUrl',
      'onboardingCompleted', 'timeFormat', 'autoOpenHistoryOnAddAutomated',
      'autoOpenHistoryOnAddManual',
    ]);

    const secretFieldSet = new Set<string>(SETTINGS_SECRET_FIELDS);
    const providedEntries = Object.entries(settings).filter(
      ([key, val]) => WRITABLE_COLUMNS.has(key) && val !== undefined
    );

    if (providedEntries.length === 0) return;

    const needsCurrentSecrets = providedEntries.some(([key]) => secretFieldSet.has(key));
    const current = needsCurrentSecrets ? settingsDb.get() : null;

    const setClauses: string[] = [];
    const params: Record<string, unknown> = {};

    for (const [key, rawVal] of providedEntries) {
      if (secretFieldSet.has(key)) {
        const secretKey = key as (typeof SETTINGS_SECRET_FIELDS)[number];
        const resolvedPlaintext = resolveSecretUpdateValue(
          rawVal as string | null | undefined,
          current ? current[secretKey] : null
        );
        params[key] = encryptIfPlaintext(resolvedPlaintext);
      } else {
        params[key] = rawVal === undefined ? null : rawVal;
      }
      setClauses.push(`${key} = @${key}`);
    }

    const stmt = db.prepare(`UPDATE settings SET ${setClauses.join(', ')} WHERE id = 1`);
    stmt.run(params);
  },
  getNextRoundRobinIndex: (activeCount: number): number => {
    if (activeCount <= 0) return 0;
    const atomicTx = db.transaction(() => {
      const row = db.prepare('SELECT roundRobinIndex FROM settings WHERE id = 1').get() as { roundRobinIndex: number } | undefined;
      const currentIndex = row?.roundRobinIndex ?? 0;
      const nextIndex = (currentIndex + 1) % activeCount;
      db.prepare('UPDATE settings SET roundRobinIndex = ? WHERE id = 1').run(nextIndex);
      return currentIndex % activeCount;
    });
    return atomicTx();
  },
  incrementApiUsage: (source: 'serpapi' | 'searchapi' | 'openfarescraper', count = 1): void => {
    const delta = Math.max(1, Math.floor(count || 1));
    if (source === 'serpapi') db.prepare('UPDATE settings SET serpApiUsed = serpApiUsed + ? WHERE id = 1').run(delta);
    if (source === 'searchapi') db.prepare('UPDATE settings SET searchApiUsed = searchApiUsed + ? WHERE id = 1').run(delta);
    if (source === 'openfarescraper') db.prepare('UPDATE settings SET openfareScraperUsed = openfareScraperUsed + ? WHERE id = 1').run(delta);
  },
  adjustProviderUsage: (
    source: 'serpapi' | 'searchapi',
    mode: 'increment' | 'set',
    value: number
  ): { previousUsed: number; newUsed: number } => {
    const columnMap: Record<'serpapi' | 'searchapi', 'serpApiUsed' | 'searchApiUsed'> = {
      serpapi: 'serpApiUsed',
      searchapi: 'searchApiUsed',
    };
    const column = columnMap[source];
    const adjustTx = db.transaction(() => {
      const row = db.prepare(`SELECT ${column} as used FROM settings WHERE id = 1`).get() as { used: number } | undefined;
      const previousUsed = row?.used ?? 0;
      const sanitizedValue = Math.max(0, Math.round(value));
      const newUsed = mode === 'increment'
        ? Math.max(0, previousUsed + sanitizedValue)
        : sanitizedValue;
      db.prepare(`UPDATE settings SET ${column} = ? WHERE id = 1`).run(newUsed);
      return { previousUsed, newUsed };
    });
    return adjustTx();
  },
  resetProviderUsage: (source: 'serpapi' | 'searchapi', newResetDate: string): void => {
    if (source === 'serpapi') {
      db.prepare('UPDATE settings SET serpApiUsed = 0, serpApiResetDate = ? WHERE id = 1').run(newResetDate);
    } else if (source === 'searchapi') {
      db.prepare('UPDATE settings SET searchApiUsed = 0, searchApiResetDate = ? WHERE id = 1').run(newResetDate);
    }
  }
};