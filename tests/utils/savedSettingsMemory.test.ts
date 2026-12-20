import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Settings } from '@/types';
import {
  rememberSavedSettings,
  resolveInitialSettings,
  shouldApplyFetchedSettings,
} from '@/utils/savedSettingsMemory';

const makeSettings = (openfareScraperEnabled: 0 | 1) => ({ id: 1, openfareScraperEnabled }) as Settings;

describe('saved settings memory', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the preloaded settings when nothing has been saved', () => {
    const preloaded = makeSettings(0);
    expect(resolveInitialSettings(preloaded)).toBe(preloaded);
    expect(resolveInitialSettings(preloaded)).toBe(preloaded);
    expect(resolveInitialSettings(null)).toBeNull();
  });

  it('returns the latest saved settings when a page reuses its preloaded data', () => {
    const dashboard = makeSettings(0);
    const settingsPage = makeSettings(0);
    resolveInitialSettings(dashboard);
    resolveInitialSettings(settingsPage);
    const saved = makeSettings(1);
    rememberSavedSettings(saved);
    expect(resolveInitialSettings(settingsPage)).toBe(saved);
    expect(resolveInitialSettings(dashboard)).toBe(saved);
  });

  it('prefers newly loaded data over earlier saved settings', () => {
    const older = makeSettings(0);
    resolveInitialSettings(older);
    rememberSavedSettings(makeSettings(1));
    const fresh = makeSettings(0);
    expect(resolveInitialSettings(fresh)).toBe(fresh);
    expect(resolveInitialSettings(older)).toBe(fresh);
  });

  it('remembers nothing on the server', () => {
    vi.unstubAllGlobals();
    const preloaded = makeSettings(0);
    resolveInitialSettings(preloaded);
    rememberSavedSettings(makeSettings(1));
    expect(resolveInitialSettings(preloaded)).toBe(preloaded);
  });

  it('applies fetched settings only when they differ and the user has not edited', () => {
    const opened = makeSettings(0);
    expect(shouldApplyFetchedSettings(opened, opened, makeSettings(1))).toBe(true);
    expect(shouldApplyFetchedSettings(opened, opened, makeSettings(0))).toBe(false);
    expect(shouldApplyFetchedSettings(opened, { ...opened }, makeSettings(1))).toBe(false);
    expect(shouldApplyFetchedSettings(null, null, makeSettings(1))).toBe(true);
  });
});
