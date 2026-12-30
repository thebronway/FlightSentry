import { Flight, ParsedFlightEmailEvent } from '../../types';
import { inboxEmailsDb } from '../../db/inboxEmails';
import { emptyInboxActionDetails, inboxActionsDb } from '../../db/inboxActions';
import { matchesAirportOrMetro } from '../../utils/coLocations';
import { isBookedFlight } from '../../utils/flightHelpers';
import { parseFlightLegs } from '../../utils/flightLegs';
import { isInSameAirportArea, normalizeReturnAirports, resolveReturnRoute } from '../../utils/returnAirports';

function getFlightPnrSet(flight: Flight): Set<string> {
  const pnrs = new Set<string>();
  if (flight.pnr?.trim()) pnrs.add(flight.pnr.trim().toUpperCase());
  if (flight.operatingPnr?.trim()) pnrs.add(flight.operatingPnr.trim().toUpperCase());
  for (const leg of parseFlightLegs(flight.legs)) {
    if (leg.pnr?.trim()) pnrs.add(leg.pnr.trim().toUpperCase());
  }
  for (const leg of parseFlightLegs(flight.returnLegs)) {
    if (leg.pnr?.trim()) pnrs.add(leg.pnr.trim().toUpperCase());
  }
  return pnrs;
}

function getEventPnrList(event: ParsedFlightEmailEvent): string[] {
  const pnrs = new Set<string>();
  if (event.pnr?.trim()) pnrs.add(event.pnr.trim().toUpperCase());
  if (event.operatingPnr?.trim()) pnrs.add(event.operatingPnr.trim().toUpperCase());
  for (const leg of event.legs || []) {
    if (leg.pnr?.trim()) pnrs.add(leg.pnr.trim().toUpperCase());
  }
  for (const leg of event.returnLegs || []) {
    if (leg.pnr?.trim()) pnrs.add(leg.pnr.trim().toUpperCase());
  }
  return Array.from(pnrs);
}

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
        isBookedFlight(f) &&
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
  if (event.tripType === 'round_trip' && flight.tripType === 'round_trip') {
    const eventReturn = resolveReturnRoute(event);
    const savedReturn = resolveReturnRoute(flight);
    if (eventReturn.origin && savedReturn.origin && !matchesAirportOrMetro(savedReturn.origin, eventReturn.origin)) {
      return true;
    }
    if (
      eventReturn.destination &&
      savedReturn.destination &&
      !matchesAirportOrMetro(savedReturn.destination, eventReturn.destination)
    ) {
      return true;
    }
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
    const unwatchedPool = pool.filter((f) => f.status === 'Watching');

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

  const eventPnrs = getEventPnrList(event);
  if (eventPnrs.length > 0) {
    const pnrMatches = pool.filter((f) => {
      const flightPnrs = getFlightPnrSet(f);
      return eventPnrs.some((code) => flightPnrs.has(code));
    });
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

/**
 * Pairs outbound and return segments sharing a confirmation code (PNR) and
 * reversed origin/destination (including other airports in the same area) into a
 * single cohesive round-trip `ParsedFlightEmailEvent`.
 */
export function pairRoundTripEmailEvents(
  events: ParsedFlightEmailEvent[]
): ParsedFlightEmailEvent[] {
  if (events.length < 2) return events;

  const consumed = new Set<number>();
  const paired: ParsedFlightEmailEvent[] = [];

  for (let i = 0; i < events.length; i++) {
    if (consumed.has(i)) continue;
    const first = events[i];
    const firstPnr = (first.pnr || '').trim().toUpperCase();

    if (
      !firstPnr ||
      !first.origin ||
      !first.destination ||
      !first.departureDate ||
      first.tripType === 'round_trip'
    ) {
      paired.push(first);
      continue;
    }

    const findReturn = (isSamePlace: (a: string, b: string) => boolean): number =>
      events.findIndex((candidate, j) => {
        if (j <= i || consumed.has(j)) return false;
        if (candidate.tripType === 'round_trip' || candidate.eventType !== first.eventType) return false;
        if ((candidate.pnr || '').trim().toUpperCase() !== firstPnr) return false;
        if (!candidate.origin || !candidate.destination || !candidate.departureDate) return false;
        return (
          isSamePlace(first.origin!, candidate.destination) && isSamePlace(first.destination!, candidate.origin)
        );
      });
    // An exact reverse wins over a return from or to another airport in the same area
    const exactIdx = findReturn(matchesAirportOrMetro);
    const matchIdx = exactIdx !== -1 ? exactIdx : findReturn(isInSameAirportArea);

    if (matchIdx === -1) {
      paired.push(first);
      continue;
    }

    consumed.add(i);
    consumed.add(matchIdx);
    const second = events[matchIdx];

    // Order chronologically so outbound is always the earlier date
    const [outbound, inbound] =
      second.departureDate! < first.departureDate! ? [second, first] : [first, second];

    const mergedPrice = outbound.price ?? inbound.price ?? null;
    const mergedCurrency = outbound.currency ?? inbound.currency ?? null;
    const mergedIsPoints = outbound.isPoints === 1 || inbound.isPoints === 1 ? 1 : 0;
    const mergedTaxes = outbound.taxesAmount ?? inbound.taxesAmount ?? null;
    const mergedTaxesCurrency = outbound.taxesCurrency ?? inbound.taxesCurrency ?? null;

    paired.push({
      ...outbound,
      tripType: 'round_trip',
      operatingPnr: outbound.operatingPnr ?? inbound.operatingPnr ?? null,
      legs: outbound.legs ?? null,
      returnDate: inbound.departureDate ?? null,
      returnDepartureTime: inbound.departureTime ?? null,
      returnArrivalTime: inbound.arrivalTime ?? null,
      returnAirline: inbound.airline ?? null,
      returnFlightNumber: inbound.flightNumber ?? null,
      returnLegs: inbound.legs ?? null,
      ...normalizeReturnAirports({
        tripType: 'round_trip',
        origin: outbound.origin,
        destination: outbound.destination,
        returnOrigin: inbound.origin,
        returnDestination: inbound.destination,
      }),
      price: mergedPrice,
      currency: mergedCurrency,
      isPoints: mergedIsPoints,
      taxesAmount: mergedTaxes,
      taxesCurrency: mergedTaxesCurrency,
    });
  }

  return paired;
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

export function reconcilePendingInboxEmailsForEvent(
  eventType: ParsedFlightEmailEvent['eventType'],
  matchedFlightId: number | null
): { skipEnqueue: boolean } {
  if (!matchedFlightId) return { skipEnqueue: false };
  const pending = inboxEmailsDb.listPending();

  if (eventType === 'rebook') {
    for (const item of pending) {
      if (item.eventType === 'cancellation' && item.matchedFlightId === matchedFlightId) {
        inboxEmailsDb.markDenied(item.id);
        inboxActionsDb.insert({
          action: 'superseded',
          flightId: null,
          emailId: item.id,
          scheduleChangeId: null,
          details: emptyInboxActionDetails(),
        });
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