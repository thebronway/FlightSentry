import { Settings } from '@/types';

export type DataSourceProviderKey = 'serpapi' | 'searchapi' | 'openfarescraper';

export const ALL_DATA_SOURCE_PROVIDERS: readonly DataSourceProviderKey[] = [
  'serpapi',
  'searchapi',
  'openfarescraper',
] as const;

export function getOrderedProviders(rawStrategy?: string | null): DataSourceProviderKey[] {
  const normalized = (rawStrategy || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is DataSourceProviderKey =>
      (ALL_DATA_SOURCE_PROVIDERS as readonly string[]).includes(s)
    );

  const result: DataSourceProviderKey[] = [];
  for (const key of normalized) {
    if (!result.includes(key)) result.push(key);
  }
  for (const key of ALL_DATA_SOURCE_PROVIDERS) {
    if (!result.includes(key)) result.push(key);
  }
  return result;
}

export function normalizeStrategyOrder(rawStrategy?: string | null): string {
  return getOrderedProviders(rawStrategy).join(',');
}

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