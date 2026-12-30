import { Flight, RouteItinerary, RouteSegment, TrackedFlightLeg } from '@/types';
import { isValidAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { extractItineraryDepartureDate } from '@/utils/flexDates';
import { parseFlightLegs } from '@/utils/flightLegs';
import { hasReturnSlice } from '@/utils/itinerarySlices';

export interface ReturnFlightDetails {
  itineraryType: 'nonstop' | 'layover';
  airline: string;
  flightNumber: string;
  legs: TrackedFlightLeg[];
  /** Blank when not known, or when the return reverses the outbound flight */
  returnOrigin: string;
  returnDestination: string;
}

export interface PairedFlightFields {
  departureDate?: string; // YYYY-MM-DD
  legs?: TrackedFlightLeg[];
  returnAirline?: string;
  returnFlightNumber?: string;
  returnLegs?: TrackedFlightLeg[];
  returnOrigin?: string;
  returnDestination?: string;
}

export const EMPTY_RETURN_DETAILS: ReturnFlightDetails = { itineraryType: 'nonstop', airline: '', flightNumber: '', legs: [], returnOrigin: '', returnDestination: '' };

export function isRoundTripFlight(flight?: Pick<Flight, 'tripType' | 'returnDate'> | null): boolean {
  return flight?.tripType === 'round_trip' && Boolean(flight.returnDate);
}

/** Converts stored flight segments to tracked legs; undefined for nonstops or incomplete segment data. */
export function toTrackedLegs(segments?: RouteSegment[] | null): TrackedFlightLeg[] | undefined {
  if (!Array.isArray(segments) || segments.length < 2) return undefined;
  const legs = parseFlightLegs(
    segments.map(({ airline, flightNumber, origin, destination }) => ({ airline, flightNumber, origin, destination }))
  );
  return legs.length >= 2 ? legs : undefined;
}

/** Why a stored trip cannot be tracked flight by flight, or null when it can. */
export function getUntrackableTripReason(it?: RouteItinerary | null): string | null {
  for (const segments of [it?.legs, it && hasReturnSlice(it) ? it.returnLegs : null]) {
    if (!segments || segments.length < 2 || toTrackedLegs(segments)) continue;
    return segments.some((segment, i) => i > 0 && segment.origin !== segments[i - 1].destination)
      ? 'Changes airports, so it cannot be tracked yet'
      : 'Flight details are incomplete, so it cannot be tracked';
  }
  return null;
}

/** Carries an itinerary's date, connecting flights and return flight into the convert window. */
export function buildPairedFlightFields(it?: RouteItinerary | null): PairedFlightFields {
  if (!it) return {};
  const outbound: PairedFlightFields = {
    departureDate: extractItineraryDepartureDate(it) || undefined,
    legs: toTrackedLegs(it.legs),
  };
  if (!hasReturnSlice(it)) return outbound;
  const returnLegs = toTrackedLegs(it.returnLegs);
  return {
    ...outbound,
    returnAirline: returnLegs?.[0].airline || (it.returnAirline || '').trim().toUpperCase() || undefined,
    returnFlightNumber: returnLegs?.[0].flightNumber || (it.returnFlightNumber || '').trim() || undefined,
    returnLegs,
    returnOrigin: it.returnOrigin || undefined,
    returnDestination: it.returnDestination || undefined,
  };
}

function buildDirectionKey(airline?: string, flightNumber?: string, legs?: TrackedFlightLeg[]): string {
  if (legs && legs.length >= 2) return legs.map((l) => `${l.airline}${l.flightNumber}`).join('+');
  return `${airline || ''}-${flightNumber || 'var'}`;
}

export function buildCandidateKey(c: PairedFlightFields & { airline: string; flightNumber?: string }): string {
  const outbound = buildDirectionKey(c.airline, c.flightNumber, c.legs);
  const flights = c.returnAirline
    ? `${outbound}|${buildDirectionKey(c.returnAirline, c.returnFlightNumber, c.returnLegs)}`
    : outbound;
  return c.departureDate ? `${flights}@${c.departureDate}` : flights;
}

export function toReturnDetails(fields: PairedFlightFields): ReturnFlightDetails {
  const legs = fields.returnLegs && fields.returnLegs.length >= 2 ? fields.returnLegs : [];
  return {
    itineraryType: legs.length >= 2 ? 'layover' : 'nonstop',
    airline: legs[0]?.airline || fields.returnAirline || '',
    flightNumber: legs[0]?.flightNumber || fields.returnFlightNumber || '',
    legs,
    returnOrigin: legs[0]?.origin || fields.returnOrigin || '',
    returnDestination: legs[legs.length - 1]?.destination || fields.returnDestination || '',
  };
}

/** Blank return details that keep the return airports the flight already watches. */
export function toBlankReturnDetails(flight?: Flight | null): ReturnFlightDetails {
  return {
    ...EMPTY_RETURN_DETAILS,
    returnOrigin: flight?.returnOrigin || '',
    returnDestination: flight?.returnDestination || '',
  };
}

/** Starting return details: the picked option, else the return flight already tracked, else blank. */
export function resolveInitialReturnDetails(
  flight: Flight,
  candidate?: PairedFlightFields | null
): ReturnFlightDetails {
  if (!isRoundTripFlight(flight)) return EMPTY_RETURN_DETAILS;
  if (candidate) return toReturnDetails(candidate);
  if (flight.searchMode !== 'FlightNumber') return toBlankReturnDetails(flight);
  return toReturnDetails({
    returnAirline: (flight.returnAirline || '').trim().toUpperCase(),
    returnFlightNumber: (flight.returnFlightNumber || '').trim(),
    returnLegs: parseFlightLegs(flight.returnLegs),
    returnOrigin: flight.returnOrigin || undefined,
    returnDestination: flight.returnDestination || undefined,
  });
}

/** Returns the first problem in a connecting itinerary, or null when every leg is usable. */
export function validateConnectingLegs(legs: TrackedFlightLeg[], prefix = 'Leg'): string | null {
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const label = `${prefix} ${i + 1}`;
    if (!isValidAirlineCode(leg.airline)) return `${label}: Carrier must be a valid 2-character IATA airline code (e.g. DL, B6).`;
    if (!leg.flightNumber || !/^\d+$/.test(leg.flightNumber.trim())) return `${label}: Numeric flight number is required.`;
    if (!/^[A-Z]{3}$/.test(leg.origin) || isMetroCode(leg.origin)) return `${label}: Origin must be a single 3-letter IATA airport code.`;
    if (!/^[A-Z]{3}$/.test(leg.destination) || isMetroCode(leg.destination)) return `${label}: Destination must be a single 3-letter IATA airport code.`;
    if (leg.origin === leg.destination) return `${label}: Origin and destination airports must be different.`;
  }
  if (legs[0].origin === legs[legs.length - 1].destination) {
    return 'Initial origin and final destination airports must be different.';
  }
  return null;
}
