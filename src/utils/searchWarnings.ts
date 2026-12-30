import type { SearchWarningType } from '@/types';

/** OpenFareScraper `meta.warnings` codes that are stored with a check and shown to the user. */
export const SEARCH_WARNING_META: Record<SearchWarningType, { shortLabel: string; description: string }> = {
  airline_prices_may_be_missing: {
    shortLabel: 'Some airline prices may be missing',
    description:
      'KAYAK can leave out prices sold by the airline itself when a trip returns from or to a different airport. To see one airline’s own prices, add only that airline under Airline Inclusions.',
  },
  matching_trips_may_be_missing: {
    shortLabel: 'Some trips may be missing',
    description:
      'KAYAK returns a limited list that mixes every combination of this trip’s airports, so some trips using your airports may not be listed. Finding none does not mean the trip is sold out.',
  },
};

export const NO_MATCHING_TRIPS_LISTED =
  'KAYAK listed no trips using these airports. Its list is limited, so the trip may still be available.';

export function normalizeSearchWarnings(raw?: unknown): SearchWarningType[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return (Object.keys(SEARCH_WARNING_META) as SearchWarningType[]).filter((code) => list.includes(code));
}

export function serializeSearchWarnings(raw?: unknown): string | null {
  const warnings = normalizeSearchWarnings(raw);
  return warnings.length > 0 ? JSON.stringify(warnings) : null;
}

/** True when a check found nothing, but KAYAK's limited list means the trip may still be available. */
export function isLimitedListMiss(status: string, rawWarnings?: unknown): boolean {
  return status === 'SoldOut' && normalizeSearchWarnings(rawWarnings).includes('matching_trips_may_be_missing');
}
