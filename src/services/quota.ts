import { settingsDb } from '../db/settings';
import { calculateNextResetDate, getTodayDateString } from '../utils/date';
import { Settings } from '../types';

export const evaluateQuotaReadOnly = (settings: Settings): Settings => {
  const today = getTodayDateString(settings.timezone);
  let effectiveSettings = settings;

  const evaluateProvider = (
    provider: 'serpapi' | 'searchapi',
    quotaMode?: 'monthly' | 'one-time' | null,
    resetDay?: number | null,
    resetDate?: string | null
  ) => {
    if (quotaMode === 'one-time') {
      return;
    }
    const effectiveDay =
      resetDay !== undefined && resetDay !== null && resetDay >= 1 && resetDay <= 31
        ? resetDay
        : 1;

    if (resetDate && today >= resetDate) {
      const nextReset = calculateNextResetDate(effectiveDay, settings.timezone);
      if (effectiveSettings === settings) {
        effectiveSettings = { ...settings };
      }
      if (provider === 'serpapi') {
        effectiveSettings.serpApiUsed = 0;
        effectiveSettings.serpApiResetDate = nextReset;
      } else {
        effectiveSettings.searchApiUsed = 0;
        effectiveSettings.searchApiResetDate = nextReset;
      }
    }
  };

  evaluateProvider('serpapi', settings.serpApiQuotaMode, settings.serpApiResetDay, settings.serpApiResetDate);
  evaluateProvider('searchapi', settings.searchApiQuotaMode, settings.searchApiResetDay, settings.searchApiResetDate);

  return effectiveSettings;
};

export const checkAndResetQuota = (settings: Settings): Settings => {
  const today = getTodayDateString(settings.timezone);
  let changed = false;

  const checkProvider = (
    provider: 'serpapi' | 'searchapi',
    quotaMode?: 'monthly' | 'one-time' | null,
    resetDay?: number | null,
    resetDate?: string | null
  ) => {
    if (quotaMode === 'one-time') {
      return;
    }
    const effectiveDay =
      resetDay !== undefined && resetDay !== null && resetDay >= 1 && resetDay <= 31
        ? resetDay
        : 1;

    if (resetDate && today >= resetDate) {
      console.log(`[Quota] Resetting ${provider} monthly quota usage (reached ${resetDate}).`);
      const nextReset = calculateNextResetDate(effectiveDay, settings.timezone);
      settingsDb.resetProviderUsage(provider, nextReset);
      changed = true;
    }
  };

  checkProvider('serpapi', settings.serpApiQuotaMode, settings.serpApiResetDay, settings.serpApiResetDate);
  checkProvider('searchapi', settings.searchApiQuotaMode, settings.searchApiResetDay, settings.searchApiResetDate);

  return changed ? settingsDb.get() : settings;
};

export const canMakeApiCall = (settings: Settings): boolean => {
  if (settings.globalPause === 1) return false;
  const hasSerp = settings.serpApiEnabled === 1 && settings.serpApiPaused !== 1 && (settings.serpApiQuota === 0 || settings.serpApiUsed < settings.serpApiQuota);
  const hasSearch = settings.searchApiEnabled === 1 && settings.searchApiPaused !== 1 && (settings.searchApiQuota === 0 || settings.searchApiUsed < settings.searchApiQuota);
  const hasScraper =
    settings.openfareScraperEnabled === 1 &&
    settings.openfareScraperPaused !== 1 &&
    Boolean((settings.openfareScraperUrl || '').trim()) &&
    Boolean((settings.openfareScraperApiKey || '').trim());
  return hasSerp || hasSearch || hasScraper;
};