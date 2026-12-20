import type { DegradedFilterType } from '@/types';

export const VALID_DEGRADED_FILTERS: readonly DegradedFilterType[] = [
  'exclude_basic_economy',
  'carry_on_bags',
  'checked_bags',
] as const;

const VALID_DEGRADED_SET = new Set<string>(VALID_DEGRADED_FILTERS);

export interface DegradedFilterMeta {
  shortLabel: string;
  title: string;
  description: string;
}

export const DEGRADED_FILTER_META: Record<DegradedFilterType, DegradedFilterMeta> = {
  exclude_basic_economy: {
    shortLabel: 'Basic Economy not excluded',
    title: 'Basic Economy Filter Not Applied',
    description:
      'The serving engine could not natively exclude Basic Economy fares on this query. Returned fares may include restrictive unbundled Basic tickets, so price-drop alerts are held back unless the starting price had the same limitation.',
  },
  carry_on_bags: {
    shortLabel: 'Carry-on bag filter unavailable',
    title: 'Carry-On Bag Filter Not Applied',
    description:
      'The serving engine could not apply the requested carry-on bag filter on this query. Returned fares may exclude carry-on baggage fees, so price-drop alerts are held back unless the starting price had the same limitation.',
  },
  checked_bags: {
    shortLabel: 'Checked bag filter unavailable',
    title: 'Checked Bag Filter Not Applied',
    description:
      'The serving engine does not support or could not apply checked-bag filtering on this query. Returned fares may exclude checked baggage fees, so price-drop alerts are held back unless the starting price had the same limitation.',
  },
};

export function normalizeDegradedFilters(
  raw?: unknown
): DegradedFilterType[] {
  if (!raw) return [];

  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      list = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(list)) return [];

  const unique: DegradedFilterType[] = [];
  for (const item of list) {
    if (typeof item === 'string' && VALID_DEGRADED_SET.has(item)) {
      const typed = item as DegradedFilterType;
      if (!unique.includes(typed)) {
        unique.push(typed);
      }
    }
  }

  return unique;
}

export function parseDegradedFilters(
  raw?: string | DegradedFilterType[] | null
): DegradedFilterType[] {
  return normalizeDegradedFilters(raw);
}

export function serializeDegradedFilters(
  raw?: string | DegradedFilterType[] | null
): string | null {
  const normalized = normalizeDegradedFilters(raw);
  return normalized.length > 0 ? JSON.stringify(normalized) : null;
}

export function formatDegradedFiltersSummary(
  raw?: string | DegradedFilterType[] | null
): string {
  const filters = normalizeDegradedFilters(raw);
  if (filters.length === 0) return '';
  return filters.map((f) => DEGRADED_FILTER_META[f].shortLabel).join(' · ');
}

export interface MeteredFilterRequestContext {
  cabinClass?: string | null;
  fareTier?: string | null;
  carryOnBags?: number | null;
  checkedBags?: number | null;
}

/**
 * Synthesizes machine-readable degraded-filter flags for metered API adapters
 * whenever a requested filter cannot be natively enforced by that provider.
 */
export function synthesizeMeteredDegradedFilters(
  provider: 'serpapi' | 'searchapi',
  context: MeteredFilterRequestContext
): DegradedFilterType[] {
  const degraded: DegradedFilterType[] = [];
  const checkedBags = typeof context.checkedBags === 'number' ? context.checkedBags : 0;

  if (provider === 'serpapi' && checkedBags > 0) {
    degraded.push('checked_bags');
  } else if (provider === 'searchapi' && checkedBags > 1) {
    // SearchApi.io Google Flights caps checked_bags at 1 per passenger
    degraded.push('checked_bags');
  }

  return degraded;
}