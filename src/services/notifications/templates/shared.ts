import { RouteItinerary } from '@/types';
import { getAirlineName } from '@/utils/airline';
import { extractIsoDatePrefix } from '@/utils/date';
import { filterOutIgnoredItineraries } from '@/utils/ignoredItineraries';

export interface CompetitorSummary {
  code: string;
  name: string;
  price: number;
  flightNumber?: string;
  departureTime?: string;
  isNonstop?: boolean;
  stops?: number;
}

export const MISSING_APP_URL_NOTE =
  'To get links that open FlightSentry, add its address under Settings → Email Scanner.';

/** The address FlightSentry is opened at, or null when it is not set and links would not work. */
export function resolveBaseUrl(appBaseUrl?: string | null): string | null {
  return (appBaseUrl || '').trim().replace(/\/+$/, '') || null;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** `2026-12-20` as `Sun, Dec 20, 2026`. Anything that is not a date is returned unchanged. */
export function formatAlertDate(raw: string): string {
  const iso = extractIsoDatePrefix(raw);
  if (!iso) return raw;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function extractCompetitorSummaries(
  itinerariesInput?: RouteItinerary[],
  metadata?: string | null,
  ignoredItineraries?: string | null
): CompetitorSummary[] {
  let itineraries: RouteItinerary[] = itinerariesInput || [];
  if (itineraries.length === 0 && metadata) {
    try {
      const parsed = JSON.parse(metadata);
      if (Array.isArray(parsed)) itineraries = parsed;
    } catch {
      // Ignored
    }
  }

  itineraries = filterOutIgnoredItineraries(itineraries, ignoredItineraries);

  const competitorMap: Record<string, CompetitorSummary> = {};
  itineraries.forEach((it) => {
    const code = (it.airline || '').toUpperCase();
    if (!code || typeof it.price !== 'number' || it.price <= 0) return;
    if (!competitorMap[code] || it.price < competitorMap[code].price) {
      competitorMap[code] = {
        code,
        name: getAirlineName(code),
        price: it.price,
        flightNumber: it.flightNumber,
        departureTime: it.departureTime,
        isNonstop: it.isNonstop,
        stops: it.stops,
      };
    }
  });

  return Object.values(competitorMap).sort((a, b) => a.price - b.price);
}
