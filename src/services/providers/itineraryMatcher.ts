import { Flight, RouteItinerary } from '../../types';
import { DataSourceResult } from './datasource';
import { normalizeAirlineCode, cleanFlightNumber, expandAlliancesToAirlines } from '../../utils/airline';
import { normalizeScheduleTime, computeArrivalDayOffset } from '../../utils/scheduleTime';
import { filterItinerariesBySearchPreferences } from '../../utils/routeIntelligence';
import { parseFlightLegs, matchesTrackedFlightLegs, matchesCodeshareDesignator } from '../../utils/flightLegs';
import { filterOutIgnoredItineraries } from '../../utils/ignoredItineraries';

export interface MatchItinerariesOptions {
  providerLabel: string;
  rawItineraryCount?: number;
}

export function matchesSingleDirectionItinerary(
  it: Pick<RouteItinerary, 'airline' | 'flightNumber' | 'legs' | 'codeshares'>,
  targetAirline: string | null | undefined,
  targetFlightNumber: string | null | undefined,
  trackedLegsInput?: string | null
): boolean {
  const trackedLegs = parseFlightLegs(trackedLegsInput);
  if (trackedLegs.length >= 2) {
    if (!Array.isArray(it.legs) || it.legs.length !== trackedLegs.length) {
      return false;
    }
    return matchesTrackedFlightLegs(it.legs, trackedLegs, it.codeshares);
  }

  const targetCode = normalizeAirlineCode(targetAirline || '', targetFlightNumber || undefined);
  const targetNum = cleanFlightNumber(targetFlightNumber || '', targetCode);
  if (!targetNum) return false;

  const topMatchesAirline = targetCode && targetCode !== 'UN' ? it.airline === targetCode : true;
  const topMatchesNum = Boolean(it.flightNumber) && it.flightNumber === targetNum;
  if (topMatchesAirline && topMatchesNum) {
    return true;
  }

  if (matchesCodeshareDesignator(it.codeshares, targetCode, targetNum)) {
    return true;
  }

  if (Array.isArray(it.legs) && it.legs.length > 0) {
    return it.legs.some((leg) => {
      const legCode = normalizeAirlineCode(leg.airline || '', leg.flightNumber);
      const legNum = cleanFlightNumber(leg.flightNumber || '', legCode);
      const legMatchesAirline =
        targetCode && targetCode !== 'UN' ? legCode === targetCode : true;
      return legMatchesAirline && legNum === targetNum;
    });
  }

  return false;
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
    const targetItinerary = sortedByPrice.find((it) => {
      const outboundMatched = matchesSingleDirectionItinerary(
        it,
        flight.airline,
        flight.flightNumber,
        flight.legs
      );
      if (!outboundMatched) return false;

      if (hasReturnTarget) {
        const returnSlice: Pick<RouteItinerary, 'airline' | 'flightNumber' | 'legs' | 'codeshares'> = {
          airline: it.returnAirline || '',
          flightNumber: it.returnFlightNumber,
          legs: it.returnLegs,
          codeshares: it.returnCodeshares,
        };
        return matchesSingleDirectionItinerary(
          returnSlice,
          flight.returnAirline,
          flight.returnFlightNumber,
          flight.returnLegs
        );
      }

      return true;
    });

    if (targetItinerary && targetItinerary.price > 0) {
      let alternatives: RouteItinerary[] | undefined = undefined;
      if (flight.monitorRouteAlternatives === 1) {
        const metadataPreferences = flight.maxStops === 0 ? { ...flight, maxStops: null } : flight;
        alternatives = filterItinerariesBySearchPreferences(parsedItineraries, metadataPreferences);
        if (flight.includedAirlines) {
          const included = expandAlliancesToAirlines(flight.includedAirlines);
          alternatives = alternatives.filter((it) => included.includes(it.airline));
        }
        if (flight.excludedAirlines) {
          const excluded = expandAlliancesToAirlines(flight.excludedAirlines);
          alternatives = alternatives.filter((it) => !excluded.includes(it.airline));
        }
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
        itineraries: alternatives,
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
    const fnMsg = `${providerLabel} returned ${reportedCount} itineraries, but flight ${legSummary}${returnSummary} was not found`;
    console.warn(`[${providerLabel}] ${fnMsg}`);
    return { price: null, status: 'SoldOut', errorMessage: fnMsg };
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
  if (flight.includedAirlines) {
    const included = expandAlliancesToAirlines(flight.includedAirlines);
    candidates = candidates.filter((it) => included.includes(it.airline));
  }
  if (flight.excludedAirlines) {
    const excluded = expandAlliancesToAirlines(flight.excludedAirlines);
    candidates = candidates.filter((it) => !excluded.includes(it.airline));
  }

  const carrierFiltered = candidates;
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