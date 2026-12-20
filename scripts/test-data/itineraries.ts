import type { RouteItinerary, RouteSegment } from '../../src/types';
import { AIRLINE_THEMES } from '../../src/utils/airlineThemes';
import { addDaysToIsoDate } from '../../src/utils/flexDates';
import { TestRoute } from './routes';

const LAYOVER_MINUTES = 95;

export interface Direction {
  origin: string;
  destination: string;
  route: TestRoute;
}

/** An itinerary without a price, plus how its fare compares with the route's going rate. */
export interface Offer {
  itinerary: Omit<RouteItinerary, 'price'>;
  fareFactor: number;
}

export function reverseDirection({ origin, destination, route }: Direction): Direction {
  const { hub } = route;
  return {
    origin: destination,
    destination: origin,
    route: {
      ...route,
      shiftMinutes: -route.shiftMinutes,
      hub: {
        code: hub.code,
        firstLegMinutes: hub.secondLegMinutes,
        secondLegMinutes: hub.firstLegMinutes,
        shiftMinutes: hub.shiftMinutes - route.shiftMinutes,
      },
    },
  };
}

function localTime(date: string, minutes: number): string {
  const day = addDaysToIsoDate(date, Math.floor(minutes / 1440));
  const rest = ((minutes % 1440) + 1440) % 1440;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${day} ${pad(Math.floor(rest / 60))}:${pad(rest % 60)}`;
}

function testFlightNumber(direction: Direction, slot: number, leg: number): string {
  const seed = Array.from(direction.origin + direction.destination).reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7);
  return String(100 + ((seed + slot * 137 + leg * 411) % 1800));
}

export function buildOffer(
  direction: Direction,
  airline: string,
  date: string,
  slot: number,
  connecting: boolean
): Offer {
  const { origin, destination, route } = direction;
  const { hub } = route;
  // Long flights east leave in the evening and arrive the next day.
  const firstDeparture = route.shiftMinutes >= 240 && route.shiftMinutes < 720 ? 17 * 60 + 30 : 7 * 60 + 15;
  const departs = firstDeparture + (slot % 5) * 70;

  const segment = (
    leg: number,
    from: string,
    to: string,
    departure: number,
    arrival: number,
    durationMinutes: number
  ): RouteSegment => ({
    airline,
    flightNumber: testFlightNumber(direction, slot, leg),
    origin: from,
    destination: to,
    departureTime: localTime(date, departure),
    arrivalTime: localTime(date, arrival),
    durationMinutes,
  });

  const total = connecting ? hub.firstLegMinutes + LAYOVER_MINUTES + hub.secondLegMinutes : route.minutes;
  const arrives = departs + total + route.shiftMinutes;
  const hubArrival = departs + hub.firstLegMinutes + hub.shiftMinutes;
  const legs = connecting
    ? [
        segment(1, origin, hub.code, departs, hubArrival, hub.firstLegMinutes),
        segment(2, hub.code, destination, hubArrival + LAYOVER_MINUTES, arrives, hub.secondLegMinutes),
      ]
    : [segment(0, origin, destination, departs, arrives, route.minutes)];

  return {
    fareFactor: (connecting ? 0.9 : 1) + (slot % 5) * 0.06,
    itinerary: {
      airline,
      airlineName: AIRLINE_THEMES[airline]?.name ?? airline,
      flightNumber: legs[0].flightNumber,
      origin,
      destination,
      departureDate: date,
      departureTime: legs[0].departureTime,
      arrivalTime: legs[legs.length - 1].arrivalTime,
      duration: `${Math.floor(total / 60)}h ${total % 60}m`,
      durationMinutes: total,
      stops: legs.length - 1,
      isNonstop: !connecting,
      layoverAirports: connecting ? [hub.code] : [],
      maxLayoverMinutes: connecting ? LAYOVER_MINUTES : null,
      legs,
    },
  };
}

export function pairRoundTrip(outbound: Offer, inbound: Offer): Offer {
  const back = inbound.itinerary;
  return {
    fareFactor: outbound.fareFactor + inbound.fareFactor * 0.8,
    itinerary: {
      ...outbound.itinerary,
      returnAirline: back.airline,
      returnAirlineName: back.airlineName,
      returnFlightNumber: back.flightNumber,
      returnOrigin: back.origin,
      returnDestination: back.destination,
      returnDepartureTime: back.departureTime,
      returnArrivalTime: back.arrivalTime,
      returnDuration: back.duration,
      returnDurationMinutes: back.durationMinutes,
      returnStops: back.stops,
      returnIsNonstop: back.isNonstop,
      returnLayoverAirports: back.layoverAirports,
      returnMaxLayoverMinutes: back.maxLayoverMinutes,
      returnLegs: back.legs,
    },
  };
}
