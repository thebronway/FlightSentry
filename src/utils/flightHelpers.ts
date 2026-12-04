import { Flight, RouteItinerary } from '@/types';

/**
 * Parses a JSON-encoded or array `pointsCurrencies` value into a trimmed, non-empty string list.
 */
export function parsePointsCurrencies(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item.length > 0);
  } catch {
    return [];
  }
}

/**
 * Determines whether a flight represents a booked ticket.
 * Active flights use `status === 'Booked'`; archived `Past` flights use persisted `wasBooked === 1`.
 */
export function isBookedFlight(flight: Pick<Flight, 'status' | 'wasBooked'>): boolean {
  if (flight.status === 'Past') {
    return flight.wasBooked === 1;
  }
  return flight.status === 'Booked';
}

/**
 * Safely parses JSON-encoded itinerary arrays from `metadata` / `latestMetadata`,
 * filtering out non-object entries.
 */
export function parseItineraryMetadata(raw?: string | null): RouteItinerary[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RouteItinerary =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    );
  } catch {
    return [];
  }
}

/**
 * Safely parses a JSON-encoded plain object from `metadata` (e.g. booking milestones).
 * Returns `null` if the payload is malformed or is an array/primitive.
 */
export function parseMetadataObject(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}