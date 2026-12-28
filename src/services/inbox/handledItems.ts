import { emptyInboxActionDetails, inboxActionsDb } from '@/db/inboxActions';
import { flightDb } from '@/db/flights';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import type { HandledEmailSummary, HandledInboxItem, InboxEmailItem, ScheduleAlert } from '@/types';
import { INBOX_HISTORY_DAYS, inboxHistoryCutoff } from './recordAction';
import { UndoableAction, undoBlockedReason } from './undoRules';

export { INBOX_HISTORY_DAYS };

const NO_SAVED_VALUES = "The flight's earlier values were not saved, or the flight was deleted.";

function summarizeEmail(email: InboxEmailItem): HandledEmailSummary {
  return {
    id: email.id,
    eventType: email.eventType,
    emailSubject: email.emailSubject ?? null,
    accountLabel: email.accountLabel,
    airline: email.airline ?? null,
    flightNumber: email.flightNumber ?? null,
    origin: email.origin ?? null,
    destination: email.destination ?? null,
    departureDate: email.departureDate ?? null,
  };
}

/** An email handled without a saved action, such as before v1.1.16. */
export function actionFromEmail(email: InboxEmailItem): UndoableAction | null {
  if (email.status !== 'denied') return null;
  return {
    id: null,
    action: 'denied',
    flightId: null,
    emailId: email.id,
    scheduleChangeId: null,
    details: { ...emptyInboxActionDetails(), emails: [{ id: email.id, edited: {} }] },
    handledAt: email.resolvedAt ?? '',
  };
}

/** A schedule change handled without a saved action. A switch cannot be undone: the old values are not known. */
export function actionFromAlert(alert: ScheduleAlert): UndoableAction | null {
  const acknowledged = alert.kind === 'retimed' && alert.state === 'accepted';
  if (alert.kind === 'ignore_moved' || (alert.state !== 'dismissed' && !acknowledged)) return null;
  return {
    id: null,
    action: acknowledged ? 'acknowledged' : 'dismissed',
    flightId: alert.flightId,
    emailId: null,
    scheduleChangeId: alert.id,
    details: { ...emptyInboxActionDetails(), scheduleChanges: [{ id: alert.id, suggestion: alert.suggestion }] },
    handledAt: alert.resolvedAt ?? '',
  };
}

/** Items handled in the last 30 days, newest first. */
export function listHandledInboxItems(): HandledInboxItem[] {
  const cutoff = inboxHistoryCutoff();
  const actions = inboxActionsDb.getSince(cutoff);
  const emailIds = new Set(actions.flatMap((a) => [a.emailId, ...a.details.emails.map((e) => e.id)]));
  const alertIds = new Set(
    actions.flatMap((a) => [a.scheduleChangeId, ...a.details.scheduleChanges.map((c) => c.id)])
  );

  const recorded = actions
    .filter((a) => a.action !== 'superseded')
    .map((a): HandledInboxItem => {
      const email = a.emailId ? inboxEmailsDb.getById(a.emailId) : undefined;
      return {
        key: `action-${a.id}`,
        action: a.action,
        email: email ? summarizeEmail(email) : null,
        scheduleChange: a.scheduleChangeId ? scheduleAlertsDb.getById(a.scheduleChangeId) : null,
        flightId: a.flightId,
        handledAt: a.handledAt,
        undoBlockedReason: undoBlockedReason(a),
        undoDeletesFlight: a.action === 'flight_added',
      };
    });

  const emails = inboxEmailsDb
    .getHandledSince(cutoff)
    .filter((email) => !emailIds.has(email.id))
    .map((email): HandledInboxItem => {
      const action = actionFromEmail(email);
      const flightId = email.matchedFlightId ?? null;
      return {
        key: `email-${email.id}`,
        action: action?.action ?? 'applied',
        email: summarizeEmail(email),
        scheduleChange: null,
        flightId: flightId && flightDb.getById(flightId) ? flightId : null,
        handledAt: email.resolvedAt!,
        undoBlockedReason: action ? undoBlockedReason(action) : NO_SAVED_VALUES,
        undoDeletesFlight: false,
      };
    });

  const alerts = scheduleAlertsDb
    .getHandledSince(cutoff)
    .filter((alert) => !alertIds.has(alert.id))
    .map((alert): HandledInboxItem => {
      const action = actionFromAlert(alert);
      return {
        key: `alert-${alert.id}`,
        action: action?.action ?? 'switched',
        email: null,
        scheduleChange: alert,
        flightId: alert.flightId,
        handledAt: alert.resolvedAt!,
        undoBlockedReason: action ? undoBlockedReason(action) : NO_SAVED_VALUES,
        undoDeletesFlight: false,
      };
    });

  return [...recorded, ...emails, ...alerts].sort((a, b) => b.handledAt.localeCompare(a.handledAt));
}
