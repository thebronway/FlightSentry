import type { Flight, RouteItinerary, RouteSegment } from '@/types';
import { getLayoverAirports, parseFlightLegs } from '@/utils/flightLegs';
import { resolveReturnRoute } from '@/utils/returnAirports';
import { isRoundTripFlight } from './convertFlightDetails';

function withDayOffset(time?: string | null, offset?: number | null): string {
  return time ? `${time}${offset ? ` +${offset}` : ''}` : '';
}

/** Tracked legs carry no times, so only the first departure and last arrival are known. */
function toSegments(rawLegs: string | null | undefined, departureTime: string, arrivalTime: string): RouteSegment[] {
  const legs = parseFlightLegs(rawLegs);
  return legs.map(({ airline, flightNumber, origin, destination }, i) => ({
    airline, flightNumber, origin, destination, durationMinutes: 0,
    departureTime: i === 0 ? departureTime : '',
    arrivalTime: i === legs.length - 1 ? arrivalTime : '',
  }));
}

/** The specific flight a card already tracks, for when the latest check does not list it. */
export function buildStoredItinerary(flight: Flight): RouteItinerary {
  const departureTime = flight.departureTime || '';
  const arrivalTime = withDayOffset(flight.arrivalTime, flight.arrivalDayOffset);
  const legs = toSegments(flight.legs, departureTime, arrivalTime);
  const outbound: RouteItinerary = {
    airline: legs[0]?.airline || flight.airline || '',
    flightNumber: legs[0]?.flightNumber || flight.flightNumber || '',
    origin: flight.origin || undefined,
    destination: flight.destination || undefined,
    price: flight.currentPrice,
    departureDate: flight.departureDate,
    departureTime,
    arrivalTime,
    ...(legs.length > 0 ? { legs, stops: legs.length - 1, layoverAirports: getLayoverAirports(legs) } : {}),
  };
  if (!isRoundTripFlight(flight)) return outbound;

  const returnDepartureTime = flight.returnDepartureTime || '';
  const returnArrivalTime = withDayOffset(flight.returnArrivalTime, flight.returnArrivalDayOffset);
  const returnRoute = resolveReturnRoute(flight);
  const returnLegs = toSegments(flight.returnLegs, returnDepartureTime, returnArrivalTime);
  return {
    ...outbound,
    returnAirline: returnLegs[0]?.airline || flight.returnAirline || '',
    returnFlightNumber: returnLegs[0]?.flightNumber || flight.returnFlightNumber || '',
    returnOrigin: returnRoute.origin || undefined,
    returnDestination: returnRoute.destination || undefined,
    returnDepartureTime,
    returnArrivalTime,
    ...(returnLegs.length > 0
      ? { returnLegs, returnStops: returnLegs.length - 1, returnLayoverAirports: getLayoverAirports(returnLegs) }
      : {}),
  };
}
