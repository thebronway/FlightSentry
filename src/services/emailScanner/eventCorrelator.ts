import { Flight, ParsedFlightEmailEvent } from '../../types';
import { emailQueueDb } from '../../db/emailQueue';
import { matchesAirportOrMetro } from '../../utils/coLocations';

function isFlightAllowedByWatchFilters(flight: Flight, airlineCode: string): boolean {
  if (!airlineCode) return true;
  if (flight.excludedAirlines) {
    const excluded = flight.excludedAirlines
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (excluded.includes(airlineCode)) return false;
  }
  if (flight.includedAirlines) {
    const included = flight.includedAirlines
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (included.length > 0 && !included.includes(airlineCode)) {
      return false;
    }
  }
  return true;
}

function isTrackedBookedFlight(flight: Flight): boolean {
  return (
    flight.status === 'Booked' ||
    (flight.purchasePrice !== null &&
      flight.purchasePrice !== undefined &&
      flight.purchasePrice > 0) ||
    Boolean(flight.pnr && flight.pnr.trim())
  );
}

function findBookedFlightForRebook(
  event: ParsedFlightEmailEvent,
  flights: Flight[]
): Flight | null {
  const eventAirline = (event.airline || '').trim().toUpperCase();
  const eventFlightNum = (event.flightNumber || '').trim();
  const eventOrigin = (event.origin || '').trim().toUpperCase();
  const eventDest = (event.destination || '').trim().toUpperCase();
  const eventDate = (event.departureDate || '').trim();

  if (!eventAirline || !eventFlightNum || !eventOrigin || !eventDest || !eventDate) {
    return null;
  }

  return (
    flights.find(
      (f) =>
        f.status !== 'Past' &&
        isTrackedBookedFlight(f) &&
        (f.airline || '').trim().toUpperCase() === eventAirline &&
        (f.flightNumber || '').trim() === eventFlightNum &&
        f.departureDate === eventDate &&
        matchesAirportOrMetro(f.origin, eventOrigin) &&
        matchesAirportOrMetro(f.destination, eventDest)
    ) || null
  );
}

function hasMaterialScheduleChange(
  event: ParsedFlightEmailEvent,
  flight: Flight
): boolean {
  const eventAirline = (event.airline || '').trim().toUpperCase();
  const eventFlightNum = (event.flightNumber || '').trim();
  const eventOrigin = (event.origin || '').trim().toUpperCase();
  const eventDest = (event.destination || '').trim().toUpperCase();
  const eventDate = (event.departureDate || '').trim();
  const eventDepTime = (event.departureTime || '').trim();
  const eventArrTime = (event.arrivalTime || '').trim();

  if (eventAirline && (flight.airline || '').trim().toUpperCase() !== eventAirline) {
    return true;
  }
  if (eventFlightNum && (flight.flightNumber || '').trim() !== eventFlightNum) {
    return true;
  }
  if (eventOrigin && flight.origin && !matchesAirportOrMetro(flight.origin, eventOrigin)) {
    return true;
  }
  if (eventDest && flight.destination && !matchesAirportOrMetro(flight.destination, eventDest)) {
    return true;
  }
  if (eventDate && flight.departureDate && flight.departureDate !== eventDate) {
    return true;
  }
  if (eventDepTime && (flight.departureTime || '').trim() !== eventDepTime) {
    return true;
  }
  if (eventArrTime && (flight.arrivalTime || '').trim() !== eventArrTime) {
    return true;
  }
  return false;
}

export function findMatchingFlightId(
  event: ParsedFlightEmailEvent,
  flights: Flight[]
): number | null {
  const activeFlights = flights.filter((f) => f.status !== 'Past');
  const pool = activeFlights.length > 0 ? activeFlights : flights;

  const eventPnr = (event.pnr || '').trim().toUpperCase();
  const eventAirline = (event.airline || '').trim().toUpperCase();
  const eventFlightNum = (event.flightNumber || '').trim();
  const eventOrigin = (event.origin || '').trim().toUpperCase();
  const eventDest = (event.destination || '').trim().toUpperCase();
  const eventDate = (event.departureDate || '').trim();

  if (event.eventType === 'new_booking') {
    const unwatchedPool = pool.filter(
      (f) =>
        f.status !== 'Booked' &&
        !(f.purchasePrice !== null && f.purchasePrice !== undefined && f.purchasePrice > 0) &&
        !f.pnr
    );

    if (eventDate) {
      if (eventAirline && eventFlightNum) {
        const watchedFlightMatch = unwatchedPool.find(
          (f) =>
            f.searchMode === 'FlightNumber' &&
            (f.airline || '').toUpperCase() === eventAirline &&
            (f.flightNumber || '').trim() === eventFlightNum &&
            f.departureDate === eventDate &&
            (!eventOrigin || !f.origin || matchesAirportOrMetro(f.origin, eventOrigin)) &&
            (!eventDest || !f.destination || matchesAirportOrMetro(f.destination, eventDest))
        );
        if (watchedFlightMatch) return watchedFlightMatch.id;
      }

      if (eventOrigin && eventDest) {
        const watchedRouteMatches = unwatchedPool.filter(
          (f) =>
            f.searchMode === 'Route' &&
            f.departureDate === eventDate &&
            matchesAirportOrMetro(f.origin, eventOrigin) &&
            matchesAirportOrMetro(f.destination, eventDest)
        );
        if (watchedRouteMatches.length > 0) {
          const filterCompatible = watchedRouteMatches.find((f) =>
            isFlightAllowedByWatchFilters(f, eventAirline)
          );
          if (filterCompatible) return filterCompatible.id;
          return watchedRouteMatches[0].id;
        }
      }
    }

    return null;
  }

  if (eventPnr) {
    const pnrMatches = pool.filter(
      (f) => f.pnr && f.pnr.trim().toUpperCase() === eventPnr
    );
    if (pnrMatches.length === 1) {
      return pnrMatches[0].id;
    }
    if (pnrMatches.length > 1) {
      const exactLeg = pnrMatches.find(
        (f) =>
          (!eventOrigin || matchesAirportOrMetro(f.origin, eventOrigin)) &&
          (!eventDest || matchesAirportOrMetro(f.destination, eventDest)) &&
          (!eventDate || f.departureDate === eventDate)
      );
      if (exactLeg) return exactLeg.id;
      return pnrMatches[0].id;
    }
  }

  if (eventAirline && eventFlightNum && eventDate) {
    const flightNumMatch = pool.find(
      (f) =>
        (f.airline || '').toUpperCase() === eventAirline &&
        (f.flightNumber || '').trim() === eventFlightNum &&
        f.departureDate === eventDate
    );
    if (flightNumMatch) return flightNumMatch.id;
  }

  if (eventOrigin && eventDest && eventDate) {
    const routeDateMatches = pool.filter(
      (f) =>
        matchesAirportOrMetro(f.origin, eventOrigin) &&
        matchesAirportOrMetro(f.destination, eventDest) &&
        f.departureDate === eventDate
    );
    if (routeDateMatches.length === 1) {
      return routeDateMatches[0].id;
    }
    if (routeDateMatches.length > 1 && eventAirline) {
      const carrierMatch = routeDateMatches.find(
        (f) => (f.airline || '').toUpperCase() === eventAirline
      );
      if (carrierMatch) return carrierMatch.id;
    }
  }

  return null;
}

export function correlateEventWithTrackedFlights(
  rawEvent: ParsedFlightEmailEvent,
  flights: Flight[]
): { event: ParsedFlightEmailEvent; matchedFlightId: number | null } | null {
  const event: ParsedFlightEmailEvent = { ...rawEvent };

  if (event.eventType === 'new_booking') {
    const bookedMatch = findBookedFlightForRebook(event, flights);
    if (bookedMatch) {
      event.eventType = 'rebook';
      return { event, matchedFlightId: bookedMatch.id };
    }
  }

  const matchedFlightId = findMatchingFlightId(event, flights);

  if (event.eventType === 'schedule_change') {
    if (!matchedFlightId) return null;
    const matchedFlight = flights.find((f) => f.id === matchedFlightId);
    if (!matchedFlight || !hasMaterialScheduleChange(event, matchedFlight)) {
      return null;
    }
  }

  return { event, matchedFlightId };
}

export function reconcilePendingQueueForEvent(
  eventType: ParsedFlightEmailEvent['eventType'],
  matchedFlightId: number | null
): { skipEnqueue: boolean } {
  if (!matchedFlightId) return { skipEnqueue: false };
  const pending = emailQueueDb.listPending();

  if (eventType === 'rebook') {
    for (const item of pending) {
      if (item.eventType === 'cancellation' && item.matchedFlightId === matchedFlightId) {
        emailQueueDb.markDenied(item.id);
      }
    }
    return { skipEnqueue: false };
  }

  if (eventType === 'cancellation') {
    const hasPendingRebook = pending.some(
      (item) => item.eventType === 'rebook' && item.matchedFlightId === matchedFlightId
    );
    if (hasPendingRebook) {
      return { skipEnqueue: true };
    }
  }

  return { skipEnqueue: false };
}