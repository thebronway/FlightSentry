import type { Settings } from '../../types';
import type { DataSourceProviderKey } from '../../utils/settingsHelpers';

export type BackupProviderKey = Exclude<DataSourceProviderKey, 'openfarescraper'>;

const isOn = (val: unknown): boolean => val === 1 || val === true || val === '1' || val === 'true';

/** Credits a backup has left. A quota of 0 means unlimited. */
export function getBackupCreditsLeft(settings: Settings, backup: BackupProviderKey): number {
  const quota = backup === 'serpapi' ? settings.serpApiQuota : settings.searchApiQuota;
  const used = backup === 'serpapi' ? settings.serpApiUsed : settings.searchApiUsed;
  return quota === 0 ? Infinity : Math.max(0, quota - used);
}

/** OpenFareScraper is enabled, not paused in FlightSentry, and has a URL and key. */
export function isMainSourceUsable(settings: Settings): boolean {
  return (
    isOn(settings.openfareScraperEnabled) &&
    !isOn(settings.openfareScraperPaused) &&
    Boolean((settings.openfareScraperUrl || '').trim()) &&
    Boolean((settings.openfareScraperApiKey || '').trim())
  );
}

function isBackupUsable(settings: Settings, backup: BackupProviderKey): boolean {
  const [enabled, paused, key] =
    backup === 'serpapi'
      ? [settings.serpApiEnabled, settings.serpApiPaused, settings.serpApiKey]
      : [settings.searchApiEnabled, settings.searchApiPaused, settings.searchApiKey];
  return (
    isOn(enabled) &&
    !isOn(paused) &&
    Boolean((key || '').trim()) &&
    getBackupCreditsLeft(settings, backup) > 0
  );
}

/**
 * The sources to try for one check: OpenFareScraper first, then the usable backups with the most
 * credits left first. SerpAPI cannot filter by checked bags, so it goes last when they are required.
 */
export function resolveSourceOrder(
  settings: Settings,
  options: { needsCheckedBags: boolean }
): DataSourceProviderKey[] {
  const backups = (['serpapi', 'searchapi'] as const).filter((key) => isBackupUsable(settings, key));

  if (backups.length === 2) {
    const searchApiFirst =
      options.needsCheckedBags ||
      getBackupCreditsLeft(settings, 'searchapi') > getBackupCreditsLeft(settings, 'serpapi');
    if (searchApiFirst) backups.reverse();
  }

  return isMainSourceUsable(settings) ? ['openfarescraper', ...backups] : backups;
}
