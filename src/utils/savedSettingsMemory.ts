import type { Settings } from '@/types';
import { areSettingsShallowEqual } from './settingsHelpers';

// Next.js can hand a page the same preloaded settings again after the user has saved changes.
// Preloaded settings seen before may be out of date, so the latest known settings are used instead.
const seenPreloads = new WeakSet<Settings>();
let latestSettings: Settings | null = null;

// The server shares this module between requests, so nothing is remembered there.
const isBrowser = () => typeof window !== 'undefined';

/** Call only with settings returned by the server. */
export function rememberSavedSettings(saved: Settings): void {
  if (isBrowser()) latestSettings = saved;
}

export function resolveInitialSettings(preloaded: Settings | null): Settings | null {
  if (!preloaded || !isBrowser()) return preloaded;
  if (seenPreloads.has(preloaded)) return latestSettings ?? preloaded;
  seenPreloads.add(preloaded);
  latestSettings = preloaded;
  return preloaded;
}

/**
 * Decides whether settings fetched in the background should replace what is on screen.
 * They are ignored once the user has edited or saved anything since the page opened.
 */
export function shouldApplyFetchedSettings(
  opened: Settings | null,
  current: Settings | null,
  fetched: Settings
): boolean {
  return current === opened && !areSettingsShallowEqual(current, fetched);
}
