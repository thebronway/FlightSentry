import { Flight, PriceHistory, RouteItinerary, TrackedFlightLeg } from '@/types';
import { cleanFlightNumber, normalizeAirlineCode } from './airline';
import { matchesCodeshareDesignator, matchesTrackedFlightLegs, parseFlightLegs } from './flightLegs';

export interface TrackedItineraryTarget {
  airline?: string | null;
  flightNumber?: string | null;
  legs?: string | TrackedFlightLeg[] | null;
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: string | TrackedFlightLeg[] | null;
}

export function matchesSingleDirectionItinerary(
  it: Pick<RouteItinerary, 'airline' | 'flightNumber' | 'legs' | 'codeshares'>,
  targetAirline: string | null | undefined,
  targetFlightNumber: string | null | undefined,
  trackedLegsInput?: string | TrackedFlightLeg[] | null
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

/** Matches the outbound and, when the target names one, the return flight of a stored itinerary. */
export function matchesTrackedItinerary(it: RouteItinerary, target: TrackedItineraryTarget): boolean {
  if (!matchesSingleDirectionItinerary(it, target.airline, target.flightNumber, target.legs)) return false;
  const hasReturnTarget = Boolean(target.returnFlightNumber) || parseFlightLegs(target.returnLegs).length >= 2;
  if (!hasReturnTarget) return true;
  return matchesSingleDirectionItinerary(
    {
      airline: it.returnAirline || '',
      flightNumber: it.returnFlightNumber,
      legs: it.returnLegs,
      codeshares: it.returnCodeshares,
    },
    target.returnAirline,
    target.returnFlightNumber,
    target.returnLegs
  );
}

export function findTrackedItinerary(
  itineraries: RouteItinerary[],
  target: TrackedItineraryTarget
): RouteItinerary | null {
  return (
    itineraries
      .filter((it) => typeof it.price === 'number' && it.price > 0)
      .sort((a, b) => a.price - b.price)
      .find((it) => matchesTrackedItinerary(it, target)) || null
  );
}

/**
 * Resolves the price a check contributes to a tracked flight: the tracked flight's own fare when the check
 * stored or recorded it, otherwise the cheapest of `candidates` (checks made before the flight was pinned).
 */
export function resolveCheckWinner(
  record: PriceHistory,
  storedItineraries: RouteItinerary[],
  candidates: RouteItinerary[],
  target?: TrackedItineraryTarget | null
): Pick<PriceHistory, 'price' | 'airline' | 'flightNumber'> {
  if (target) {
    const label = { airline: target.airline || record.airline, flightNumber: target.flightNumber || null };
    const tracked = findTrackedItinerary(candidates, target);
    if (tracked) return { price: tracked.price, ...label };
    const isRecordedFlight =
      (record.airline || '').toUpperCase() === (target.airline || '').toUpperCase() &&
      record.flightNumber === target.flightNumber;
    if (isRecordedFlight && !findTrackedItinerary(storedItineraries, target)) {
      return { price: record.price, ...label };
    }
  }
  const cheapest = candidates.reduce((best, it) => (it.price < best.price ? it : best));
  return {
    price: cheapest.price,
    airline: cheapest.airline || record.airline,
    flightNumber: cheapest.flightNumber || null,
  };
}

/** The specific flight a card tracks, or null for route watches. */
export function getTrackedTarget(
  flight: (TrackedItineraryTarget & Partial<Pick<Flight, 'searchMode' | 'tripType'>>) | null | undefined
): TrackedItineraryTarget | null {
  if (!flight || flight.searchMode !== 'FlightNumber' || !flight.flightNumber) return null;
  const isRoundTrip = flight.tripType === 'round_trip';
  return {
    airline: flight.airline,
    flightNumber: flight.flightNumber,
    legs: flight.legs,
    returnAirline: isRoundTrip ? flight.returnAirline : null,
    returnFlightNumber: isRoundTrip ? flight.returnFlightNumber : null,
    returnLegs: isRoundTrip ? flight.returnLegs : null,
  };
}
