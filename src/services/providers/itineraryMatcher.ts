import { Flight, RouteItinerary } from '../../types';
import { DataSourceResult } from './datasource';
import { normalizeAirlineCode, cleanFlightNumber, expandAlliancesToAirlines } from '../../utils/airline';
import { normalizeScheduleTime, computeArrivalDayOffset } from '../../utils/scheduleTime';
import { ensureItineraryIncluded, filterItinerariesBySearchPreferences } from '../../utils/routeIntelligence';
import { parseFlightLegs } from '../../utils/flightLegs';
import { matchesTrackedItinerary } from '../../utils/trackedItinerary';
import { filterOutIgnoredItineraries } from '../../utils/ignoredItineraries';

export interface MatchItinerariesOptions {
  providerLabel: string;
  rawItineraryCount?: number;
  /** The itineraries are the provider's full flight list, so a missing tracked flight is not listed. */
  listComplete?: boolean;
}

/** Applies carrier inclusion/exclusion lists to the outbound and, when known, return carrier. */
function filterByAirlineLists(
  itineraries: RouteItinerary[],
  flight: Pick<Flight, 'includedAirlines' | 'excludedAirlines'>
): RouteItinerary[] {
  const included = flight.includedAirlines ? expandAlliancesToAirlines(flight.includedAirlines) : null;
  const excluded = flight.excludedAirlines ? expandAlliancesToAirlines(flight.excludedAirlines) : [];
  return itineraries.filter((it) => {
    const carriers = it.returnAirline ? [it.airline, it.returnAirline] : [it.airline];
    return carriers.every((c) => (!included || included.includes(c)) && !excluded.includes(c));
  });
}

export function matchAndFilterItineraries(
  flight: Flight,
  parsedItineraries: RouteItinerary[],
  options: MatchItinerariesOptions
): DataSourceResult {
  const { providerLabel } = options;
  const reportedCount = options.rawItineraryCount ?? parsedItineraries.length;
  const trackedLegs = parseFlightLegs(flight.legs);
  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const trackedReturnLegs = isRoundTrip ? parseFlightLegs(flight.returnLegs) : [];
  const hasReturnTarget =
    isRoundTrip && (Boolean(flight.returnFlightNumber) || trackedReturnLegs.length >= 2);

  // 1. Specific Flight Number (or Multi-Leg Layover Itinerary) matching
  if (flight.searchMode === 'FlightNumber' && (flight.flightNumber || trackedLegs.length >= 2)) {
    const targetCode = normalizeAirlineCode(flight.airline || '', flight.flightNumber || undefined);
    const targetNum = cleanFlightNumber(flight.flightNumber || '', targetCode);

    const sortedByPrice = [...parsedItineraries].sort((a, b) => a.price - b.price);
    const targetItinerary = sortedByPrice.find((it) =>
      matchesTrackedItinerary(
        it,
        hasReturnTarget ? flight : { ...flight, returnAirline: null, returnFlightNumber: null, returnLegs: null }
      )
    );

    if (targetItinerary && targetItinerary.price > 0) {
      let alternatives: RouteItinerary[] = [];
      if (flight.monitorRouteAlternatives === 1) {
        const metadataPreferences = flight.maxStops === 0 ? { ...flight, maxStops: null } : flight;
        alternatives = filterByAirlineLists(
          filterItinerariesBySearchPreferences(parsedItineraries, metadataPreferences),
          flight
        );
      }

      const rawDepTime =
        targetItinerary.departureTime || targetItinerary.legs?.[0]?.departureTime;
      const rawArrTime =
        targetItinerary.arrivalTime ||
        targetItinerary.legs?.[targetItinerary.legs.length - 1]?.arrivalTime;
      const rawRetDepTime =
        targetItinerary.returnDepartureTime || targetItinerary.returnLegs?.[0]?.departureTime;
      const rawRetArrTime =
        targetItinerary.returnArrivalTime ||
        targetItinerary.returnLegs?.[targetItinerary.returnLegs.length - 1]?.arrivalTime;

      return {
        price: targetItinerary.price,
        status: 'Success',
        leadingAirline: targetCode && targetCode !== 'UN' ? targetCode : targetItinerary.airline,
        leadingFlightNumber: flight.flightNumber,
        matchedDepartureTime: normalizeScheduleTime(rawDepTime),
        matchedArrivalTime: normalizeScheduleTime(rawArrTime),
        matchedArrivalDayOffset: computeArrivalDayOffset(rawDepTime, rawArrTime, flight.departureDate),
        ...(isRoundTrip
          ? {
              matchedReturnDepartureTime: normalizeScheduleTime(rawRetDepTime),
              matchedReturnArrivalTime: normalizeScheduleTime(rawRetArrTime),
              matchedReturnArrivalDayOffset: computeArrivalDayOffset(
                rawRetDepTime,
                rawRetArrTime,
                flight.returnDate
              ),
            }
          : {}),
        matchedItinerary: targetItinerary,
        itineraries: ensureItineraryIncluded(alternatives, targetItinerary),
      };
    }

    const legSummary =
      trackedLegs.length >= 2
        ? trackedLegs.map((l) => `${l.airline} ${l.flightNumber} (${l.origin}->${l.destination})`).join(' + ')
        : `${targetCode} ${targetNum}`;
    const returnSummary = hasReturnTarget
      ? trackedReturnLegs.length >= 2
        ? ` / RET ${trackedReturnLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' + ')}`
        : ` / RET ${flight.returnAirline || ''} ${flight.returnFlightNumber || ''}`
      : '';
    const fnMsg = options.listComplete
      ? `${providerLabel} returned the full list of ${reportedCount} itineraries, but flight ${legSummary}${returnSummary} is not listed`
      : `${providerLabel} returned ${reportedCount} itineraries, but flight ${legSummary}${returnSummary} was not found`;
    console.warn(`[${providerLabel}] ${fnMsg}`);
    return {
      price: null,
      status: 'SoldOut',
      ...(options.listComplete ? { notListed: true } : {}),
      errorMessage: fnMsg,
    };
  }

  // 2. Route Mode: apply carrier filters and search preferences
  let candidates: RouteItinerary[] = parsedItineraries;
  if (flight.airline && flight.airline.toUpperCase() !== 'ALL') {
    const targetCode = normalizeAirlineCode(flight.airline);
    const target = flight.airline.toLowerCase();
    candidates = candidates.filter(
      (it) =>
        it.airline === targetCode ||
        it.airline.toLowerCase() === target ||
        (it.airlineName?.toLowerCase().includes(target) ?? false)
    );
  }
  const carrierFiltered = filterByAirlineLists(candidates, flight);
  candidates = filterOutIgnoredItineraries(
    filterItinerariesBySearchPreferences(carrierFiltered, flight),
    flight.ignoredItineraries
  );
  const metadataPreferences = flight.maxStops === 0 ? { ...flight, maxStops: null } : flight;
  const eligibleItineraries = filterItinerariesBySearchPreferences(
    carrierFiltered,
    metadataPreferences
  );

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.price - b.price);
    const lowest = candidates[0];
    return {
      price: lowest.price,
      status: 'Success',
      leadingAirline: lowest.airline,
      leadingFlightNumber: lowest.flightNumber,
      itineraries: eligibleItineraries,
    };
  }

  const filterSummary = `${providerLabel} returned ${parsedItineraries.length} priced itineraries, but 0 matched filters (airline=${flight.airline || 'ALL'}, included=${flight.includedAirlines || 'none'}, excluded=${flight.excludedAirlines || 'none'}, maxStops=${flight.maxStops ?? 'any'}, window=${flight.earliestDeparture || '*'}-${flight.latestDeparture || '*'}, noRedeye=${flight.noRedeye ?? 0})`;
  console.warn(`[${providerLabel}] ${filterSummary}`);
  return { price: null, status: 'SoldOut', errorMessage: filterSummary };
}