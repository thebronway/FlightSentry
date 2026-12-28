import { flightDb } from '@/db/flights';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import type { Flight, InboxAction, ScheduleAlert } from '@/types';

/** An action to undo. Items handled without a saved action have no `id`. */
export type UndoableAction = Omit<InboxAction, 'id'> & { id: number | null };

/** Values that price checks also update, so a newer value does not mean the user edited the flight. */
const CHECK_UPDATED_FIELDS = new Set([
  'currentPrice',
  'nextCheckAt',
  'departureTime',
  'arrivalTime',
  'arrivalDayOffset',
  'returnDepartureTime',
  'returnArrivalTime',
  'returnArrivalDayOffset',
]);

const alertGroup = (alert: ScheduleAlert) => (alert.kind === 'retimed' ? 'retimed' : 'missing');

/** The flight with an action's changes put back. A price found by a later check is kept. */
export function restoredFlightValues(flight: Flight, action: UndoableAction): Partial<Flight> {
  const values: Record<string, unknown> = {};
  const current = flight as unknown as Record<string, unknown>;
  for (const [field, change] of Object.entries(action.details.flightChanges)) {
    if (field === 'currentPrice' && current[field] !== change.after) continue;
    values[field] = change.before;
  }
  return values as Partial<Flight>;
}

/** Why an action cannot be undone, in words for the user, or null when it can. */
export function undoBlockedReason(action: UndoableAction): string | null {
  const { emails, scheduleChanges, flightChanges } = action.details;
  if (action.action === 'flight_deleted') return 'The flight was deleted and cannot be restored.';
  if (action.action === 'superseded') return 'A newer email replaced this one.';

  const flight = action.flightId ? flightDb.getById(action.flightId) : undefined;
  const changesFlight = action.action === 'flight_added' || Object.keys(flightChanges).length > 0;
  if (changesFlight && !flight) return 'The flight was deleted and cannot be restored.';
  if (flight?.status === 'Past' && (changesFlight || scheduleChanges.length > 0)) {
    return 'The flight is in the past.';
  }

  if (flight && action.action !== 'flight_added') {
    const current = flight as unknown as Record<string, unknown>;
    const edited = Object.entries(flightChanges).some(
      ([field, change]) =>
        !CHECK_UPDATED_FIELDS.has(field) && current[field] !== change.after && current[field] !== change.before
    );
    if (edited) return 'The flight was changed again after this.';
  }

  const foundEmails = emails.map(({ id }) => inboxEmailsDb.getById(id)).filter((e) => e !== undefined);
  const foundAlerts = scheduleChanges.map(({ id }) => scheduleAlertsDb.getById(id)).filter((a) => a !== null);
  if (foundEmails.length + foundAlerts.length === 0) return 'This item no longer exists.';
  if (foundEmails.some((e) => e.status === 'pending') || foundAlerts.some((a) => a.state === 'pending')) {
    return 'This item is already in the Inbox.';
  }
  if (foundEmails.some((e) => inboxEmailsDb.hasOtherActiveCopy(e.id, e.dedupeKey))) {
    return 'A newer copy of this email was already handled or is in the Inbox.';
  }

  for (const alert of foundAlerts) {
    const alertFlight = flightDb.getById(alert.flightId);
    if (!alertFlight) return 'The flight was deleted and cannot be restored.';
    const newer = scheduleAlertsDb
      .getByFlightId(alert.flightId)
      .some((a) => a.id > alert.id && a.state === 'pending' && alertGroup(a) === alertGroup(alert));
    if (newer) return 'A newer schedule change for this flight is in the Inbox.';
    const restored = { ...alertFlight, ...restoredFlightValues(alertFlight, action) };
    if (restored.searchMode === 'FlightNumber' && restored.flightNumber !== alert.previous.flightNumber) {
      return 'The flight was changed again after this.';
    }
  }
  return null;
}
