import { Settings } from '@/types';

export type DataSourceProviderKey = 'serpapi' | 'searchapi' | 'openfarescraper';

/**
 * Computes a minimal PATCH payload containing only writable Settings fields that changed.
 * Strips client-only `has*`, `masked*`, and `id` metadata fields.
 */
export function diffSettingsPatch(
  prev: Settings | null,
  next: Settings
): Record<string, unknown> {
  if (!prev) {
    const full: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(next)) {
      if (key.startsWith('has') || key.startsWith('masked') || key === 'id') continue;
      full[key] = val;
    }
    return full;
  }

  const patch: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(next)) {
    if (key.startsWith('has') || key.startsWith('masked') || key === 'id') continue;
    if ((prev as unknown as Record<string, unknown>)[key] !== val) {
      patch[key] = val;
    }
  }
  return patch;
}

export function areSettingsShallowEqual(a: Settings | null, b: Settings | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keysA = Object.keys(a) as Array<keyof Settings>;
  const keysB = Object.keys(b) as Array<keyof Settings>;
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}