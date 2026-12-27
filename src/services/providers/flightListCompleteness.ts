import type { Flight } from '../../types';
import { parseFlightLegs } from '../../utils/flightLegs';

/** OpenFareScraper `meta.warnings` code (v0.7.14+) for a Google Flights list that did not fully load. */
export const GOOGLE_RESULTS_INCOMPLETE_WARNING = 'google_results_incomplete';

interface ScraperListMeta {
  provider?: 'google' | 'kayak' | 'both';
  warnings?: string[];
}

/**
 * True when the results are the full list of flights for the searched date, so a missing
 * flight is not listed rather than sold out. Only one-way, single-date searches on Google
 * Flights qualify, with the full list loaded, and for a specific flight only a single flight
 * number with route alternatives monitored (otherwise OpenFareScraper filters the list down
 * to that flight). KAYAK caps its results, and Google does not list every connection or every
 * return flight, so a miss there is not conclusive.
 */
export function isConclusiveFlightList(
  flight: Pick<
    Flight,
    'searchMode' | 'tripType' | 'returnDate' | 'legs' | 'departureFlexDays' | 'monitorRouteAlternatives'
  >,
  meta: ScraperListMeta | null | undefined
): boolean {
  if (flight.tripType === 'round_trip' && flight.returnDate) return false;
  if (flight.searchMode === 'Route' && (flight.departureFlexDays ?? 0) > 0) return false;
  if (flight.searchMode === 'FlightNumber') {
    if (flight.monitorRouteAlternatives !== 1) return false;
    if (parseFlightLegs(flight.legs).length >= 2) return false;
  }
  if (meta?.provider !== 'google') return false;
  const warnings = Array.isArray(meta.warnings) ? meta.warnings : [];
  return !warnings.includes(GOOGLE_RESULTS_INCOMPLETE_WARNING);
}
