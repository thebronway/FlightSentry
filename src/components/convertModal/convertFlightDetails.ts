import { Flight, RouteItinerary, RouteSegment, TrackedFlightLeg } from '@/types';
import { isValidAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { parseFlightLegs } from '@/utils/flightLegs';
import { hasReturnSlice } from '@/utils/itinerarySlices';

export interface ReturnFlightDetails {
  itineraryType: 'nonstop' | 'layover';
  airline: string;
  flightNumber: string;
  legs: TrackedFlightLeg[];
}

export interface PairedFlightFields {
  legs?: TrackedFlightLeg[];
  returnAirline?: string;
  returnFlightNumber?: string;
  returnLegs?: TrackedFlightLeg[];
}

export const EMPTY_RETURN_DETAILS: ReturnFlightDetails = { itineraryType: 'nonstop', airline: '', flightNumber: '', legs: [] };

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

/** Carries both directions of a round-trip itinerary into the convert window; empty for one-way. */
export function buildPairedFlightFields(it?: RouteItinerary | null): PairedFlightFields {
  if (!it || !hasReturnSlice(it)) return {};
  const returnLegs = toTrackedLegs(it.returnLegs);
  return {
    legs: toTrackedLegs(it.legs),
    returnAirline: returnLegs?.[0].airline || (it.returnAirline || '').trim().toUpperCase() || undefined,
    returnFlightNumber: returnLegs?.[0].flightNumber || (it.returnFlightNumber || '').trim() || undefined,
    returnLegs,
  };
}

function buildDirectionKey(airline?: string, flightNumber?: string, legs?: TrackedFlightLeg[]): string {
  if (legs && legs.length >= 2) return legs.map((l) => `${l.airline}${l.flightNumber}`).join('+');
  return `${airline || ''}-${flightNumber || 'var'}`;
}

export function buildCandidateKey(c: PairedFlightFields & { airline: string; flightNumber?: string }): string {
  const outbound = buildDirectionKey(c.airline, c.flightNumber, c.legs);
  return c.returnAirline ? `${outbound}|${buildDirectionKey(c.returnAirline, c.returnFlightNumber, c.returnLegs)}` : outbound;
}

export function toReturnDetails(fields: PairedFlightFields): ReturnFlightDetails {
  const legs = fields.returnLegs && fields.returnLegs.length >= 2 ? fields.returnLegs : [];
  return {
    itineraryType: legs.length >= 2 ? 'layover' : 'nonstop',
    airline: legs[0]?.airline || fields.returnAirline || '',
    flightNumber: legs[0]?.flightNumber || fields.returnFlightNumber || '',
    legs,
  };
}

/** Starting return details: the picked option, else the return flight already tracked, else blank. */
export function resolveInitialReturnDetails(
  flight: Flight,
  candidate?: PairedFlightFields | null
): ReturnFlightDetails {
  if (!isRoundTripFlight(flight)) return EMPTY_RETURN_DETAILS;
  if (candidate) return toReturnDetails(candidate);
  if (flight.searchMode !== 'FlightNumber') return EMPTY_RETURN_DETAILS;
  return toReturnDetails({
    returnAirline: (flight.returnAirline || '').trim().toUpperCase(),
    returnFlightNumber: (flight.returnFlightNumber || '').trim(),
    returnLegs: parseFlightLegs(flight.returnLegs),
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
