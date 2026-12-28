import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { inboxActionsDb } from '@/db/inboxActions';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import { settingsDb } from '@/db/settings';
import { FlightServiceError } from '@/services/flights/errors';
import type { Flight, InboxEmailItem } from '@/types';
import { calculateNextCheck } from '@/utils/queue';
import { actionFromAlert, actionFromEmail } from './handledItems';
import { inboxHistoryCutoff } from './recordAction';
import { UndoableAction, restoredFlightValues, undoBlockedReason } from './undoRules';

export interface UndoInboxActionResult {
  emailIds: number[]; // Returned to the Inbox
  scheduleChangeIds: number[];
  flightId: number | null; // The restored flight
  deletedFlightId: number | null;
}

function findAction(key: string): UndoableAction | null {
  const match = /^(action|email|alert)-([1-9]\d{0,14})$/.exec(key);
  if (!match) throw new FlightServiceError(400, 'bad_request', 'Invalid Inbox item.');
  const id = Number(match[2]);
  let action: UndoableAction | null = null;
  if (match[1] === 'action') {
    action = inboxActionsDb.getById(id);
  } else if (match[1] === 'email') {
    const email = inboxEmailsDb.getById(id);
    action = email ? actionFromEmail(email) : null;
  } else {
    const alert = scheduleAlertsDb.getById(id);
    action = alert ? actionFromAlert(alert) : null;
  }
  return action && action.handledAt >= inboxHistoryCutoff() ? action : null;
}

function restoreFlight(flight: Flight, action: UndoableAction): void {
  const values = restoredFlightValues(flight, action);
  if (Object.keys(values).length === 0) return;
  const restored = { ...flight, ...values };
  flightDb.update(flight.id, {
    ...values,
    nextCheckAt: restored.isPaused === 1 ? null : calculateNextCheck(restored, settingsDb.get()),
  });
  for (const id of action.details.historyIds) historyDb.deleteById(flight.id, id);
}

function reopenEmail({ id, edited }: UndoableAction['details']['emails'][number]): boolean {
  if (!inboxEmailsDb.getById(id)) return false;
  const original = Object.fromEntries(Object.entries(edited).map(([field, change]) => [field, change.before]));
  // The email's first match may have been deleted since.
  if (original.matchedFlightId && !flightDb.getById(Number(original.matchedFlightId))) {
    original.matchedFlightId = null;
  }
  if (Object.keys(original).length > 0) inboxEmailsDb.updateFields(id, original as Partial<InboxEmailItem>);
  inboxEmailsDb.reopen(id);
  return true;
}

/**
 * Undoes a handled Inbox item: restores the flight's earlier values and returns the item to
 * the Inbox. An email that added a flight deletes it, which needs `deleteFlight`.
 */
export function undoInboxAction(key: string, options: { deleteFlight?: boolean } = {}): UndoInboxActionResult {
  const undo = db.transaction((): UndoInboxActionResult => {
    const action = findAction(key);
    if (!action) throw new FlightServiceError(404, 'not_found', 'This item can no longer be undone.');
    const blocked = undoBlockedReason(action);
    if (blocked) throw new FlightServiceError(409, 'conflict', blocked);

    const deletesFlight = action.action === 'flight_added';
    if (deletesFlight && !options.deleteFlight) {
      throw new FlightServiceError(409, 'conflict', 'Undoing this deletes the flight and its price history. Confirm to continue.');
    }

    const flight = action.flightId ? flightDb.getById(action.flightId) : undefined;
    if (flight && !deletesFlight) restoreFlight(flight, action);

    const emailIds = action.details.emails.filter(reopenEmail).map((e) => e.id);
    const scheduleChangeIds: number[] = [];
    for (const { id, suggestion } of action.details.scheduleChanges) {
      if (!scheduleAlertsDb.getById(id)) continue;
      scheduleAlertsDb.reopen(id, suggestion);
      scheduleChangeIds.push(id);
    }

    if (action.id !== null) inboxActionsDb.delete(action.id);
    if (flight && deletesFlight) flightDb.delete(flight.id);
    return {
      emailIds,
      scheduleChangeIds,
      flightId: flight && !deletesFlight ? flight.id : null,
      deletedFlightId: flight && deletesFlight ? flight.id : null,
    };
  });

  try {
    return undo.immediate();
  } catch (err: any) {
    // Later edits to other fields can make the earlier values invalid together, such as a flight now tracked manually.
    if (typeof err?.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT')) {
      throw new FlightServiceError(409, 'conflict', 'The flight was changed again after this.');
    }
    throw err;
  }
}
