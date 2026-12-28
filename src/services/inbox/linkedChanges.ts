import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import {
  ApplyInboxEmailResult,
  BulkApplyInboxEmailsResult,
  InboxEmailOverrides,
  applyInboxEmail,
} from '@/services/emailScanner/inboxApplier';
import {
  acceptScheduleAlert,
  dismissScheduleAlert,
  findRelatedChangeEmail,
} from '@/services/flights/scheduleAlerts';
import { updateFlightStatus } from '@/services/flights/updateFlight';
import type { Flight, ScheduleAlert } from '@/types';
import { recordInboxAction } from './recordAction';

/*
 * An airline email and a price check can report the same change for a flight. The Inbox shows
 * them as one item, so an action on either one also closes the other. Each pair is updated in
 * one transaction.
 */

const CHANGE_EMAIL_EVENTS = new Set(['schedule_change', 'cancellation']);

function pendingAlertsFor(flightId: number): ScheduleAlert[] {
  return scheduleAlertsDb.getPending().filter((a) => a.flightId === flightId);
}

/** Emails closed by a price-check action are marked denied: their own update was not applied. */
function closeRelatedEmail(flightId: number): number | null {
  const email = findRelatedChangeEmail(flightId);
  if (!email) return null;
  inboxEmailsDb.markDenied(email.id);
  return email.id;
}

export function acceptScheduleChange(
  alertId: number,
  choice?: { airline: string; flightNumber: string } | null
): { alert: ScheduleAlert; flight: Flight; closedEmailId: number | null } {
  const target = { scheduleChangeId: alertId, flightId: scheduleAlertsDb.getById(alertId)?.flightId ?? null };
  return recordInboxAction(target, () => {
    const result = acceptScheduleAlert(alertId, choice);
    return {
      action: result.alert.kind === 'retimed' ? 'acknowledged' : 'switched',
      result: { ...result, closedEmailId: closeRelatedEmail(result.alert.flightId) },
    };
  });
}

/** Dismisses a schedule change and its email. With `stopTracking`, also pauses the flight. */
export function dismissScheduleChange(
  alertId: number,
  options: { stopTracking?: boolean } = {}
): { alert: ScheduleAlert; closedEmailId: number | null } {
  const target = { scheduleChangeId: alertId, flightId: scheduleAlertsDb.getById(alertId)?.flightId ?? null };
  return recordInboxAction(target, () => {
    const alert = dismissScheduleAlert(alertId);
    if (options.stopTracking) updateFlightStatus(alert.flightId, { isPaused: 1 });
    return {
      action: options.stopTracking ? 'stopped_tracking' : 'dismissed',
      result: { alert, closedEmailId: closeRelatedEmail(alert.flightId) },
    };
  });
}

/** Applies an Inbox email. A schedule change or cancellation email also closes the flight's schedule change. */
export function applyInboxEmailWithChange(
  emailId: number,
  overrides?: InboxEmailOverrides
): ApplyInboxEmailResult & { closedScheduleChangeIds: number[] } {
  const flightId =
    overrides?.matchedFlightId !== undefined
      ? overrides.matchedFlightId
      : inboxEmailsDb.getById(emailId)?.matchedFlightId ?? null;
  return recordInboxAction({ emailId, flightId }, () => {
    const email = inboxEmailsDb.getById(emailId);
    const linked =
      email && email.matchedFlightId && CHANGE_EMAIL_EVENTS.has(email.eventType)
        ? pendingAlertsFor(email.matchedFlightId)
        : [];
    const result = applyInboxEmail(emailId, overrides);
    // A cancellation deletes the flight, and its schedule changes with it.
    const closed = linked.filter((a) => scheduleAlertsDb.getById(a.id));
    for (const alert of closed) scheduleAlertsDb.resolve(alert.id, 'email_applied');
    return {
      action:
        result.eventType === 'cancellation'
          ? 'flight_deleted'
          : result.flightId === flightId
          ? 'flight_updated'
          : 'flight_added',
      addedFlightId: result.flightId,
      result: { ...result, closedScheduleChangeIds: closed.map((a) => a.id) },
    };
  });
}

/** Denies an Inbox email. A schedule change or cancellation email also dismisses the flight's schedule change. */
export function denyInboxEmailWithChange(emailId: number): { closedScheduleChangeIds: number[] } {
  return recordInboxAction({ emailId, flightId: null }, () => {
    const email = inboxEmailsDb.getById(emailId);
    if (!email) throw new Error('Inbox email not found');
    if (email.status !== 'pending') throw new Error(`This Inbox email has already been ${email.status}`);
    inboxEmailsDb.markDenied(emailId);
    const linked =
      email.matchedFlightId && CHANGE_EMAIL_EVENTS.has(email.eventType) ? pendingAlertsFor(email.matchedFlightId) : [];
    for (const alert of linked) scheduleAlertsDb.resolve(alert.id, 'dismissed');
    return { action: 'denied', result: { closedScheduleChangeIds: linked.map((a) => a.id) } };
  });
}

/** Applies several emails; each succeeds or fails on its own, as before. */
export function applyBulkInboxEmailsWithChanges(ids: number[]): BulkApplyInboxEmailsResult {
  const applied: ApplyInboxEmailResult[] = [];
  const failed: Array<{ id: number; error: string }> = [];
  for (const id of ids) {
    try {
      applied.push(applyInboxEmailWithChange(id));
    } catch (err: any) {
      failed.push({ id, error: err?.message || 'Unable to apply this Inbox email' });
    }
  }
  return { applied, failed };
}
