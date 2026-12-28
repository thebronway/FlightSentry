import { flightDb } from '@/db/flights';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import type {
  Flight,
  InboxEmailItem,
  PendingScheduleAlert,
  ScheduleAlert,
  ScheduleAlertFlightSummary,
  ScheduleEntry,
} from '@/types';
import { computeArrivalDayOffset, normalizeScheduleTime } from '@/utils/scheduleTime';
import { FlightServiceError } from './errors';
import { updateFlight } from './updateFlight';
import { updateFlightIgnoredItineraries } from './ignoreItinerary';

const EMAIL_CHANGE_EVENTS = new Set(['schedule_change', 'cancellation']);

function summarize(flight: Flight): ScheduleAlertFlightSummary {
  return {
    id: flight.id,
    searchMode: flight.searchMode,
    airline: flight.airline || null,
    flightNumber: flight.flightNumber || null,
    origin: flight.origin ?? null,
    destination: flight.destination ?? null,
    departureDate: flight.departureDate,
    status: flight.status,
  };
}

function requireAlert(alertId: number): ScheduleAlert {
  const alert = scheduleAlertsDb.getById(alertId);
  if (!alert) throw new FlightServiceError(404, 'not_found', 'Schedule change not found.');
  return alert;
}

function requirePending(alert: ScheduleAlert): void {
  if (alert.state !== 'pending') {
    throw new FlightServiceError(409, 'conflict', `This schedule change was already ${alert.state}.`);
  }
}

const sameFlight = (e: ScheduleEntry, airline: string, flightNumber: string) =>
  e.airline === airline.trim().toUpperCase() && e.flightNumber === flightNumber.trim();

function pendingChangeEmails() {
  return inboxEmailsDb
    .listPending()
    .filter((item) => EMAIL_CHANGE_EVENTS.has(item.eventType) && item.matchedFlightId);
}

/** Alerts waiting on the user, newest first, with the flight they belong to. Flights already flown are left out. */
export function listPendingScheduleAlerts(): PendingScheduleAlert[] {
  const pendingEmails = pendingChangeEmails();

  const result: PendingScheduleAlert[] = [];
  for (const alert of scheduleAlertsDb.getPending()) {
    const flight = flightDb.getById(alert.flightId);
    if (!flight || flight.status === 'Past') continue;
    const email = pendingEmails.find((item) => item.matchedFlightId === alert.flightId);
    result.push({ ...alert, flight: summarize(flight), relatedEmailId: email?.id ?? null });
  }
  return result;
}

/** The pending schedule change or cancellation email for a flight, if any. It pairs with the flight's alert in the Inbox. */
export function findRelatedChangeEmail(flightId: number): InboxEmailItem | null {
  return pendingChangeEmails().find((item) => item.matchedFlightId === flightId) ?? null;
}

/** A flight's alerts, newest first, and any pending schedule change email for it. */
export function listFlightScheduleAlerts(flightId: number): {
  alerts: ScheduleAlert[];
  relatedEmailId: number | null;
} {
  if (!flightDb.getById(flightId)) throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  const email = findRelatedChangeEmail(flightId);
  return { alerts: scheduleAlertsDb.getByFlightId(flightId), relatedEmailId: email?.id ?? null };
}

/**
 * Accepts an alert. For a renumbered or no-longer-listed flight, the flight switches to the
 * suggested replacement or to one of the offered options; price history is kept. For a
 * retimed flight, this acknowledges the new times, which checks already applied.
 */
export function acceptScheduleAlert(
  alertId: number,
  choice?: { airline: string; flightNumber: string } | null
): { alert: ScheduleAlert; flight: Flight } {
  const alert = requireAlert(alertId);
  requirePending(alert);
  const flight = flightDb.getById(alert.flightId);
  if (!flight) throw new FlightServiceError(404, 'not_found', 'Flight not found.');

  if (alert.kind === 'retimed') {
    scheduleAlertsDb.accept(alert.id, alert.suggestion);
    return { alert: requireAlert(alert.id), flight };
  }

  const candidates = [alert.suggestion, ...alert.options].filter((e): e is ScheduleEntry => Boolean(e));
  const chosen = choice
    ? candidates.find((e) => sameFlight(e, choice.airline, choice.flightNumber))
    : alert.suggestion;
  if (!chosen) {
    throw new FlightServiceError(
      400,
      'bad_request',
      choice ? 'Choose one of the flights offered for this alert.' : 'Choose a flight to switch to.'
    );
  }

  const updated = updateFlight(alert.flightId, {
    airline: chosen.airline,
    flightNumber: chosen.flightNumber,
    legs: null,
    departureTime: normalizeScheduleTime(chosen.departureTime),
    arrivalTime: normalizeScheduleTime(chosen.arrivalTime),
    arrivalDayOffset: computeArrivalDayOffset(chosen.departureTime, chosen.arrivalTime, flight.departureDate),
  });
  scheduleAlertsDb.accept(alert.id, chosen);
  return { alert: requireAlert(alert.id), flight: updated };
}

export function dismissScheduleAlert(alertId: number): ScheduleAlert {
  const alert = requireAlert(alertId);
  requirePending(alert);
  scheduleAlertsDb.resolve(alert.id, 'dismissed');
  return requireAlert(alert.id);
}

/** Stops ignoring the flight an ignore rule was moved to. The move is not made again. */
export function undoIgnoreMove(alertId: number): { alert: ScheduleAlert; flight: Flight } {
  const alert = requireAlert(alertId);
  if (alert.kind !== 'ignore_moved' || alert.state !== 'applied' || !alert.suggestion) {
    throw new FlightServiceError(409, 'conflict', 'Only an applied ignore move can be undone.');
  }
  const { airline, flightNumber, origin, destination } = alert.suggestion;
  const { flight } = updateFlightIgnoredItineraries(alert.flightId, {
    action: 'remove',
    rule: { airline, flightNumber, origin, destination },
  });
  scheduleAlertsDb.resolve(alert.id, 'dismissed');
  return { alert: requireAlert(alert.id), flight };
}
