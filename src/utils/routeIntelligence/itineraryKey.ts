import { RouteItinerary } from '@/types';

/**
 * Identity used to deduplicate itineraries. Includes the return slice so round-trip options that
 * share an outbound flight and fare but differ on the return are kept as separate options.
 */
export function buildItineraryKey(it: RouteItinerary): string {
  return [
    (it.airline || '').toUpperCase(),
    it.flightNumber || '',
    it.origin || '',
    it.destination || '',
    it.departureDate || '',
    it.departureTime || '',
    (it.returnAirline || '').toUpperCase(),
    it.returnFlightNumber || '',
    it.returnOrigin || '',
    it.returnDestination || '',
    it.returnDepartureTime || '',
    it.price,
  ].join('|');
}

/** Returns the list with `pinned` guaranteed to be present, sorted by price. */
export function ensureItineraryIncluded(
  itineraries: RouteItinerary[],
  pinned?: RouteItinerary | null
): RouteItinerary[] {
  if (!pinned) return itineraries;
  const pinnedKey = buildItineraryKey(pinned);
  if (itineraries.some((it) => buildItineraryKey(it) === pinnedKey)) return itineraries;
  return [...itineraries, pinned].sort((a, b) => a.price - b.price);
}
