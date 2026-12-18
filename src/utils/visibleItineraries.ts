import { Flight, RouteItinerary } from '@/types';
import { parseItineraryMetadata } from './flightHelpers';
import { filterOutIgnoredItineraries } from './ignoredItineraries';
import { getItineraryStopCount } from './routeIntelligence/stopFilter';

/**
 * Resolves the latest check's itineraries that count toward a flight's displayed price:
 * ignored flights and flights above the saved `maxStops` are removed. Nonstop watches store
 * connecting flights for the stops comparison, so raw metadata must not be displayed directly.
 */
export function getVisibleLatestItineraries(
  flight: Partial<Pick<Flight, 'latestMetadata' | 'ignoredItineraries' | 'maxStops'>>
): RouteItinerary[] {
  const active = filterOutIgnoredItineraries(
    parseItineraryMetadata(flight.latestMetadata),
    flight.ignoredItineraries
  );
  const { maxStops } = flight;
  if (typeof maxStops !== 'number') return active;
  return active.filter((it) => getItineraryStopCount(it) <= maxStops);
}
