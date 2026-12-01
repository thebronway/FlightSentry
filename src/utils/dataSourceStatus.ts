export interface DataSourceStatusResult {
  configured: boolean;
  allPaused: boolean;
  quotaExhausted: boolean;
  available: boolean;
  reason?: string;
}

export function getDataSourceStatus(settings?: any | null): DataSourceStatusResult {
  if (!settings) {
    return { configured: true, allPaused: false, quotaExhausted: false, available: true };
  }

  const isEnabled = (val: any) => val === 1 || val === true || val === '1' || val === 'true';
  const isPaused = (val: any) => val === 1 || val === true || val === '1' || val === 'true';

  const hasSerpKey = Boolean(settings.hasSerpApiKey || (settings.serpApiKey || '').trim());
  const hasSearchKey = Boolean(settings.hasSearchApiKey || (settings.searchApiKey || '').trim());
  const scraperUrl = (settings.openfareScraperUrl || '').trim();
  const hasScraperKey = Boolean(settings.hasOpenfareScraperApiKey || (settings.openfareScraperApiKey || '').trim());

  const serpConfigured = isEnabled(settings.serpApiEnabled) && hasSerpKey;
  const searchConfigured = isEnabled(settings.searchApiEnabled) && hasSearchKey;
  const scraperConfigured = isEnabled(settings.openfareScraperEnabled) && Boolean(scraperUrl) && hasScraperKey;

  const anyConfigured = serpConfigured || searchConfigured || scraperConfigured;

  if (!anyConfigured) {
    return {
      configured: false,
      allPaused: false,
      quotaExhausted: false,
      available: false,
      reason: 'No data sources configured. Please configure an API key or enable a data source in Settings.',
    };
  }

  if (settings.globalPause === 1) {
    return {
      configured: true,
      allPaused: true,
      quotaExhausted: false,
      available: false,
      reason: 'All data sources are currently paused (Global Pause is active).',
    };
  }

  const serpActive =
    serpConfigured &&
    !isPaused(settings.serpApiPaused) &&
    (settings.serpApiQuota === 0 || settings.serpApiUsed < settings.serpApiQuota);
  const searchActive =
    searchConfigured &&
    !isPaused(settings.searchApiPaused) &&
    (settings.searchApiQuota === 0 || settings.searchApiUsed < settings.searchApiQuota);
  const scraperActive = scraperConfigured && !isPaused(settings.openfareScraperPaused);

  const anyActive = serpActive || searchActive || scraperActive;

  if (!anyActive) {
    const serpExhausted = serpConfigured && settings.serpApiQuota > 0 && settings.serpApiUsed >= settings.serpApiQuota;
    const searchExhausted = searchConfigured && settings.searchApiQuota > 0 && settings.searchApiUsed >= settings.searchApiQuota;

    const allConfiguredMeteredExhausted =
      (!serpConfigured || serpExhausted) && (!searchConfigured || searchExhausted);

    if (allConfiguredMeteredExhausted && !scraperConfigured) {
      return {
        configured: true,
        allPaused: false,
        quotaExhausted: true,
        available: false,
        reason: 'All configured data sources have exhausted their monthly API quota.',
      };
    }

    return {
      configured: true,
      allPaused: true,
      quotaExhausted: false,
      available: false,
      reason: 'All configured data sources are currently paused.',
    };
  }

  return {
    configured: true,
    allPaused: false,
    quotaExhausted: false,
    available: true,
  };
}