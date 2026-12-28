import db from '@/db';
import { WRITABLE_FLIGHT_COLUMNS, flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { inboxActionsDb } from '@/db/inboxActions';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import type { InboxActionType, InboxEmailItem, ValueChange } from '@/types';

export const INBOX_HISTORY_DAYS = 30;

/** Handled items older than this are no longer listed, and their undo records are deleted. */
export function inboxHistoryCutoff(): string {
  return new Date(Date.now() - INBOX_HISTORY_DAYS * 24 * 3600 * 1000).toISOString();
}

const EMAIL_STATE_FIELDS = new Set(['status', 'resolvedAt']);

function diff(before: object, after: object, include: (key: string) => boolean): Record<string, ValueChange> {
  const changes: Record<string, ValueChange> = {};
  const next = after as Record<string, ValueChange['after']>;
  for (const [key, value] of Object.entries(before)) {
    if (include(key) && value !== next[key]) changes[key] = { before: value ?? null, after: next[key] ?? null };
  }
  return changes;
}

interface ActionTarget {
  emailId?: number;
  scheduleChangeId?: number;
  flightId: number | null; // The flight the action may change
}

interface ActionOutcome<T> {
  action: InboxActionType;
  addedFlightId?: number; // Used only for `flight_added`
  result: T;
}

/**
 * Runs an Inbox action in one transaction and saves what it changed, so it can be undone:
 * every email and schedule change it closed, the flight's changed values, and any price
 * history it added. Nothing is saved when the action fails.
 */
export function recordInboxAction<T>(target: ActionTarget, run: () => ActionOutcome<T>): T {
  return db.transaction(() => {
    const emails = inboxEmailsDb.listPending();
    const alerts = scheduleAlertsDb.getPending();
    const flight = target.flightId ? flightDb.getById(target.flightId) : undefined;
    const lastHistoryId = flight ? historyDb.latestId(flight.id) : 0;

    const { action, addedFlightId, result } = run();

    const closedEmails = emails
      .map((before) => ({ before, after: inboxEmailsDb.getById(before.id) }))
      .filter((e): e is { before: InboxEmailItem; after: InboxEmailItem } => Boolean(e.after && e.after.status !== 'pending'));
    const closedAlerts = alerts.filter((a) => {
      const after = scheduleAlertsDb.getById(a.id); // Null when deleted with its flight
      return after !== null && after.state !== 'pending';
    });
    const flightAfter = flight ? flightDb.getById(flight.id) : undefined;
    const flightId = action === 'flight_added' ? addedFlightId ?? null : flightAfter?.id ?? null;

    inboxActionsDb.insert({
      action,
      flightId,
      emailId: target.emailId ?? closedEmails[0]?.before.id ?? null,
      scheduleChangeId: target.scheduleChangeId ?? closedAlerts[0]?.id ?? null,
      details: {
        emails: closedEmails.map(({ before, after }) => ({
          id: before.id,
          edited: diff(before, after, (key) => !EMAIL_STATE_FIELDS.has(key)),
        })),
        scheduleChanges: closedAlerts.map((a) => ({ id: a.id, suggestion: a.suggestion })),
        flightChanges: flight && flightAfter ? diff(flight, flightAfter, (key) => WRITABLE_FLIGHT_COLUMNS.has(key)) : {},
        historyIds: flight && flightAfter ? historyDb.idsAfter(flight.id, lastHistoryId) : [],
      },
    });
    inboxActionsDb.pruneBefore(inboxHistoryCutoff());
    return result;
  })();
}
