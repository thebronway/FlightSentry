import { Flight, PriceHistory } from '@/types';
import { parseHistoryItineraries } from './itineraryParser';

/**
 * Whether a flight has competing route options to compare. Specific-flight checks store only the
 * matched flight, so a single stored itinerary does not count as route data.
 */
export function hasRouteAlternatives(
  flight: Pick<Flight, 'searchMode' | 'flightNumber' | 'monitorRouteAlternatives'>,
  history: PriceHistory[]
): boolean {
  const isSpecificFlight = flight.searchMode === 'FlightNumber' && Boolean(flight.flightNumber);
  if (!isSpecificFlight || flight.monitorRouteAlternatives === 1) return true;
  return history.some((record) => parseHistoryItineraries(record).length > 1);
}
