import type { Settings } from '@/types';
import { DEFAULT_SETTINGS_TAB, SettingsTabId } from '@/components/settings/settingsTabs';
import { getDataSourceStatus } from './dataSourceStatus';

export const DATA_SOURCES_CHANGED_EVENT = 'flightsentry:data-sources-changed';

export interface DataSourcesChangedDetail {
  configured: boolean;
}

/** Settings opens on Data Sources until at least one source is enabled with its credentials. */
export function getSettingsLandingTab(hasDataSource: boolean): SettingsTabId {
  return hasDataSource ? DEFAULT_SETTINGS_TAB : 'data-sources';
}

/** Call only with settings returned by the server, not with preloaded data that may be out of date. */
export function announceDataSources(settings: Settings): void {
  if (typeof window === 'undefined') return;
  const detail: DataSourcesChangedDetail = { configured: getDataSourceStatus(settings).configured };
  window.dispatchEvent(new CustomEvent(DATA_SOURCES_CHANGED_EVENT, { detail }));
}
