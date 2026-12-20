import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Settings } from '@/types';
import { getDataSourceStatus } from '@/utils/dataSourceStatus';
import { announceDataSources, DATA_SOURCES_CHANGED_EVENT, getSettingsLandingTab } from '@/utils/settingsLink';

const ofs = {
  openfareScraperEnabled: 1,
  openfareScraperUrl: 'http://openfarescraper:4001',
  hasOpenfareScraperApiKey: true,
} as Settings;

const landingTab = (settings: Partial<Settings>) =>
  getSettingsLandingTab(getDataSourceStatus(settings).configured);

describe('settings landing tab', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens Data Sources when no source is usable', () => {
    expect(landingTab({})).toBe('data-sources');
    expect(landingTab({ ...ofs, openfareScraperEnabled: 0 })).toBe('data-sources');
    expect(landingTab({ ...ofs, openfareScraperUrl: '' })).toBe('data-sources');
    expect(landingTab({ serpApiEnabled: 1 })).toBe('data-sources');
  });

  it('opens General when a source is usable, even if it is paused', () => {
    expect(landingTab(ofs)).toBe('general');
    expect(landingTab({ ...ofs, openfareScraperPaused: 1 })).toBe('general');
    expect(landingTab({ ...ofs, globalPause: 1 })).toBe('general');
    expect(landingTab({ serpApiEnabled: 1, hasSerpApiKey: true })).toBe('general');
  });

  it('announces whether a source is usable', () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const received: boolean[] = [];
    target.addEventListener(DATA_SOURCES_CHANGED_EVENT, (e) =>
      received.push((e as CustomEvent).detail.configured)
    );
    announceDataSources(ofs);
    announceDataSources({ ...ofs, openfareScraperEnabled: 0 });
    expect(received).toEqual([true, false]);
  });
});
