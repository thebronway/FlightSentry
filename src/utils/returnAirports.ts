import type { TrackedFlightLeg, TripType } from '@/types';
import { AIRPORT_TO_METRO, isMetroCode, matchesAirportOrMetro, REGIONAL_CLUSTERS, resolveToAirportList } from './coLocations';

export interface TripAirports {
  tripType?: TripType | null;
  origin?: string | null;
  destination?: string | null;
  returnOrigin?: string | null;
  returnDestination?: string | null;
}

export interface ReturnAirportOverrides {
  /** Null when the return leaves from the outbound destination */
  returnOrigin: string | null;
  /** Null when the return arrives at the outbound origin */
  returnDestination: string | null;
}

const NO_OVERRIDES: ReturnAirportOverrides = { returnOrigin: null, returnDestination: null };

function cleanAirports(input?: string | null): string | null {
  const codes = (input || '').split(',').map((code) => code.trim().toUpperCase()).filter(Boolean);
  return codes.length > 0 ? codes.join(', ') : null;
}

function areasOf(airport: string): string[] {
  const areas = Object.keys(REGIONAL_CLUSTERS).filter((key) => REGIONAL_CLUSTERS[key].airports.includes(airport));
  return AIRPORT_TO_METRO[airport] ? [...areas, AIRPORT_TO_METRO[airport]] : areas;
}

function hasSameAirports(a: string, b: string): boolean {
  const listA = resolveToAirportList(a);
  const listB = resolveToAirportList(b);
  return listA.length === listB.length && listA.every((code) => listB.includes(code));
}

/** True when every airport in `candidate` is in `reference`, or in the same area as one of its airports. */
export function isInSameAirportArea(reference?: string | null, candidate?: string | null): boolean {
  const known = resolveToAirportList(reference);
  const airports = resolveToAirportList(candidate);
  if (known.length === 0 || airports.length === 0) return false;
  return airports.every(
    (airport) =>
      known.includes(airport) ||
      known.some((other) => areasOf(other).some((area) => areasOf(airport).includes(area)))
  );
}

function resolveSide(outbound?: string | null, candidate?: string | null): string | null {
  const airports = cleanAirports(candidate);
  if (!airports || !outbound || hasSameAirports(outbound, airports)) return null;
  return airports;
}

/** The return airports to save: null for each side that simply reverses the outbound flight. */
export function normalizeReturnAirports(trip: TripAirports): ReturnAirportOverrides {
  if (trip.tripType !== 'round_trip') return NO_OVERRIDES;
  return {
    returnOrigin: resolveSide(trip.destination, trip.returnOrigin),
    returnDestination: resolveSide(trip.origin, trip.returnDestination),
  };
}

export interface ReturnAirportIssue {
  field: 'returnOrigin' | 'returnDestination';
  message: string;
}

/** Why the return airports cannot be tracked, or null when they are valid. */
export function getReturnAirportIssue(
  trip: TripAirports,
  options?: { singleAirportOnly?: boolean }
): ReturnAirportIssue | null {
  const overrides = normalizeReturnAirports(trip);
  const sides = [
    { field: 'returnOrigin' as const, label: 'Return From', value: overrides.returnOrigin, outbound: trip.destination },
    { field: 'returnDestination' as const, label: 'Return To', value: overrides.returnDestination, outbound: trip.origin },
  ];
  for (const { field, label, value, outbound } of sides) {
    if (!value) continue;
    if (options?.singleAirportOnly && (!/^[A-Z]{3}$/.test(value) || isMetroCode(value))) {
      return { field, message: `${label} must be a single 3-letter IATA airport code unless monitoring route alternatives` };
    }
    if (!isInSameAirportArea(outbound, value)) {
      return { field, message: `${label} (${value}) must be in the same area as ${outbound}` };
    }
  }
  return null;
}

/** Drops return airports that are not in the same area as the outbound airports. */
export function keepValidReturnAirports(trip: TripAirports): ReturnAirportOverrides {
  const { returnOrigin, returnDestination } = normalizeReturnAirports(trip);
  return {
    returnOrigin: isInSameAirportArea(trip.destination, returnOrigin) ? returnOrigin : null,
    returnDestination: isInSameAirportArea(trip.origin, returnDestination) ? returnDestination : null,
  };
}

/**
 * Return airports after a known return flight is taken into account. Airports already being
 * searched are kept when they cover that flight, so LON still covers a return to LCY.
 */
export function applyReturnFlightAirports(
  trip: TripAirports,
  flown: { origin?: string | null; destination?: string | null }
): ReturnAirportOverrides {
  const covers = (searched?: string | null, actual?: string | null) =>
    !actual || matchesAirportOrMetro(searched, actual);
  return normalizeReturnAirports({
    ...trip,
    returnOrigin: covers(trip.returnOrigin || trip.destination, flown.origin) ? trip.returnOrigin : flown.origin,
    returnDestination: covers(trip.returnDestination || trip.origin, flown.destination)
      ? trip.returnDestination
      : flown.destination,
  });
}

/** First departure and last arrival airport of a connecting return flight. */
export function getReturnLegAirports(
  legs?: Array<Pick<TrackedFlightLeg, 'origin' | 'destination'>> | null
): { origin: string | null; destination: string | null } {
  if (!legs || legs.length === 0) return { origin: null, destination: null };
  return { origin: legs[0].origin, destination: legs[legs.length - 1].destination };
}

export function hasDifferentReturnAirports(trip: TripAirports): boolean {
  const { returnOrigin, returnDestination } = normalizeReturnAirports(trip);
  return Boolean(returnOrigin || returnDestination);
}

/** Both return airports, falling back to the reverse of the outbound flight. */
export function resolveReturnRoute(trip: TripAirports): { origin: string | null; destination: string | null } {
  const { returnOrigin, returnDestination } = normalizeReturnAirports(trip);
  return {
    origin: returnOrigin ?? trip.destination ?? null,
    destination: returnDestination ?? trip.origin ?? null,
  };
}

/** Route text, for example "LHR → FLR", "LHR ⇄ FLR" or "LHR → FLR / FLR → LCY". */
export function formatTripRoute(trip: TripAirports, unknown = '?'): string {
  const outbound = [trip.origin || unknown, trip.destination || unknown];
  if (trip.tripType !== 'round_trip') return outbound.join(' → ');
  if (!hasDifferentReturnAirports(trip)) return outbound.join(' ⇄ ');
  const back = resolveReturnRoute(trip);
  return `${outbound.join(' → ')} / ${back.origin || unknown} → ${back.destination || unknown}`;
}
