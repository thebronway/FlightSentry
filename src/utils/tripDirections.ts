import { RouteItinerary, RouteSegment } from '@/types';
import { extractIsoDatePrefix } from './date';
import { extractItineraryDepartureDate } from './flexDates';
import { formatStopsLabel, hasReturnSlice } from './itinerarySlices';
import { computeArrivalDayOffset, normalizeScheduleTime } from './scheduleTime';

export interface TripLeg {
  airline: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  /** Days after the direction's first departure */
  departureDayOffset: number;
  arrivalDayOffset: number;
}

export interface TripLayover {
  airport: string;
  /** Set when the next flight leaves from another airport */
  nextAirport: string | null;
  minutes: number | null;
}

export interface TripDirection {
  tag: 'OUT' | 'RET' | null;
  date: string | null; // YYYY-MM-DD
  legs: TripLeg[];
  layovers: TripLayover[]; // layovers[i] is between legs[i] and legs[i + 1]
  stopsLabel: string | null;
  durationMinutes: number | null;
  codeshares: string[];
}

export function formatHoursMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

function toLocalMinutes(raw?: string | null): number | null {
  const date = extractIsoDatePrefix(raw);
  const time = normalizeScheduleTime(raw);
  if (!date || !time) return null;
  const ms = Date.parse(`${date}T${time}:00Z`);
  return Number.isNaN(ms) ? null : ms / 60000;
}

function buildLayover(arriving: RouteSegment, departing: RouteSegment): TripLayover {
  const from = toLocalMinutes(arriving.arrivalTime);
  const to = toLocalMinutes(departing.departureTime);
  return {
    airport: arriving.destination,
    nextAirport: departing.origin !== arriving.destination ? departing.origin : null,
    minutes: from !== null && to !== null && to >= from ? to - from : null,
  };
}

function buildDirection(
  segments: RouteSegment[],
  details: Omit<TripDirection, 'legs' | 'layovers'>
): TripDirection {
  const dayOffset = (time: string) => computeArrivalDayOffset(details.date, time) ?? 0;
  return {
    ...details,
    legs: segments.map(({ airline, flightNumber, origin, destination, departureTime, arrivalTime }) => ({
      airline, flightNumber, origin, destination, departureTime, arrivalTime,
      departureDayOffset: dayOffset(departureTime),
      arrivalDayOffset: dayOffset(arrivalTime),
    })),
    layovers: segments.slice(1).map((segment, i) => buildLayover(segments[i], segment)),
  };
}

/** Every flight and layover of a trip; [] when each direction is a single flight, unless `includeNonstop` is set. */
export function buildTripDirections(
  it?: RouteItinerary | null,
  options?: { departureDate?: string | null; returnDate?: string | null; includeNonstop?: boolean }
): TripDirection[] {
  if (!it) return [];
  const outLegs = it.legs ?? [];
  const isRoundTrip = hasReturnSlice(it);
  const retLegs = (isRoundTrip && it.returnLegs) || [];
  if (!options?.includeNonstop && outLegs.length < 2 && retLegs.length < 2) return [];

  const outbound = buildDirection(
    outLegs.length > 0
      ? outLegs
      : [{
          airline: it.airline, flightNumber: it.flightNumber || '', origin: it.origin || '', destination: it.destination || '',
          departureTime: it.departureTime || '', arrivalTime: it.arrivalTime || '', durationMinutes: it.durationMinutes || 0,
        }],
    {
      tag: isRoundTrip ? 'OUT' : null,
      date: extractItineraryDepartureDate(it, options?.departureDate),
      stopsLabel: formatStopsLabel(it.stops, it.isNonstop, it.layoverAirports),
      durationMinutes: it.durationMinutes || null,
      codeshares: it.codeshares || [],
    }
  );
  if (!isRoundTrip) return [outbound];

  const inbound = buildDirection(
    retLegs.length > 0
      ? retLegs
      : [{
          airline: it.returnAirline || '', flightNumber: it.returnFlightNumber || '', origin: it.returnOrigin || '', destination: it.returnDestination || '',
          departureTime: it.returnDepartureTime || '', arrivalTime: it.returnArrivalTime || '', durationMinutes: it.returnDurationMinutes || 0,
        }],
    {
      tag: 'RET',
      date:
        extractIsoDatePrefix(it.returnDepartureTime || retLegs[0]?.departureTime) ||
        extractIsoDatePrefix(options?.returnDate),
      stopsLabel: formatStopsLabel(it.returnStops, it.returnIsNonstop, it.returnLayoverAirports),
      durationMinutes: it.returnDurationMinutes || null,
      codeshares: it.returnCodeshares || [],
    }
  );
  return [outbound, inbound];
}
