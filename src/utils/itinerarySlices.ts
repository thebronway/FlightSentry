import { Flight, PriceHistory, RouteItinerary } from '@/types';
import { extractIsoDatePrefix } from './date';
import { extractItineraryDepartureDate } from './flexDates';
import { computeArrivalDayOffset } from './scheduleTime';

export interface ItinerarySlice {
  tag: 'OUT' | 'RET';
  airline: string;
  flightNumber: string | null;
  origin: string | null;
  destination: string | null;
  date: string | null; // YYYY-MM-DD
  departureTime: string | null;
  arrivalTime: string | null;
  dayOffset: number;
  stopsLabel: string | null;
  codeshares: string[];
}

export function hasReturnSlice(it?: RouteItinerary | null): boolean {
  return Boolean(it && (it.returnAirline || it.returnFlightNumber || it.returnDepartureTime));
}

export function formatStopsLabel(
  stops?: number,
  isNonstop?: boolean,
  layoverAirports?: string[]
): string | null {
  if (typeof stops !== 'number' && isNonstop === undefined) return null;
  if (stops === 0 || (typeof stops !== 'number' && isNonstop)) return 'Nonstop';
  const count = stops || 1;
  const layovers = layoverAirports && layoverAirports.length > 0 ? ` (${layoverAirports.join(', ')})` : '';
  return `${count} Stop${count > 1 ? 's' : ''}${layovers}`;
}

/** Splits a paired round-trip itinerary into display slices; returns [] when no return is stored. */
export function buildRoundTripSlices(
  it?: RouteItinerary | null,
  fallbackDates?: { departureDate?: string | null; returnDate?: string | null }
): ItinerarySlice[] {
  if (!it || !hasReturnSlice(it)) return [];

  const outDep = it.departureTime || it.legs?.[0]?.departureTime || null;
  const outArr = it.arrivalTime || it.legs?.[it.legs.length - 1]?.arrivalTime || null;
  const retDep = it.returnDepartureTime || it.returnLegs?.[0]?.departureTime || null;
  const retArr = it.returnArrivalTime || it.returnLegs?.[it.returnLegs.length - 1]?.arrivalTime || null;
  const outDate = extractItineraryDepartureDate(it, fallbackDates?.departureDate);
  const retDate = extractIsoDatePrefix(retDep) || extractIsoDatePrefix(fallbackDates?.returnDate);

  return [
    {
      tag: 'OUT',
      airline: (it.airline || '').toUpperCase(),
      flightNumber: it.flightNumber || null,
      origin: it.origin || null,
      destination: it.destination || null,
      date: outDate,
      departureTime: outDep,
      arrivalTime: outArr,
      dayOffset: computeArrivalDayOffset(outDep, outArr, outDate) ?? 0,
      stopsLabel: formatStopsLabel(it.stops, it.isNonstop, it.layoverAirports),
      codeshares: it.codeshares || [],
    },
    {
      tag: 'RET',
      airline: (it.returnAirline || '').toUpperCase(),
      flightNumber: it.returnFlightNumber || null,
      origin: it.returnOrigin || null,
      destination: it.returnDestination || null,
      date: retDate,
      departureTime: retDep,
      arrivalTime: retArr,
      dayOffset: computeArrivalDayOffset(retDep, retArr, retDate) ?? 0,
      stopsLabel: formatStopsLabel(it.returnStops, it.returnIsNonstop, it.returnLayoverAirports),
      codeshares: it.returnCodeshares || [],
    },
  ];
}

/** Finds the stored itinerary behind a check's displayed price, preferring the tracked return flight. */
export function findRecordItinerary(
  record: Pick<PriceHistory, 'price' | 'airline' | 'flightNumber'>,
  itineraries: RouteItinerary[],
  flight?: Pick<Flight, 'returnFlightNumber'> | null
): RouteItinerary | null {
  const exact = itineraries.filter(
    (it) =>
      it.price === record.price &&
      (!record.airline || it.airline === record.airline) &&
      (!record.flightNumber || it.flightNumber === record.flightNumber)
  );
  const pairedReturn = flight?.returnFlightNumber
    ? exact.find((it) => it.returnFlightNumber === flight.returnFlightNumber)
    : undefined;
  return (
    pairedReturn ||
    exact[0] ||
    itineraries.find(
      (it) => it.price === record.price || Boolean(record.airline && it.airline === record.airline)
    ) ||
    itineraries[0] ||
    null
  );
}
