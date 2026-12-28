import { flightDb } from '@/db/flights';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { settingsDb } from '@/db/settings';
import { parseConfiguredPointsCurrencies } from '@/services/emailScanner/pointsMatcher';
import { listPendingScheduleAlerts } from '@/services/flights/scheduleAlerts';
import type { InboxContents, InboxCounts, InboxFlightSummary, PendingScheduleAlert } from '@/types';

/** An email and a schedule change for the same flight are one Inbox item, so `total` counts them once. */
function toCounts(emails: number, scheduleChanges: PendingScheduleAlert[]): InboxCounts {
  const paired = scheduleChanges.filter((c) => c.relatedEmailId !== null).length;
  return { emails, scheduleChanges: scheduleChanges.length, total: emails + scheduleChanges.length - paired };
}

/** Items waiting in the Inbox: pending emails plus schedule changes found by price checks. */
export function countInbox(): InboxCounts {
  return toCounts(inboxEmailsDb.countPending(), listPendingScheduleAlerts());
}

function summarizeActiveFlights(): InboxFlightSummary[] {
  return flightDb
    .getAll()
    .filter((f) => f.status !== 'Past')
    .map((f) => ({
      id: f.id,
      airline: f.airline,
      flightNumber: f.flightNumber || null,
      origin: f.origin || null,
      destination: f.destination || null,
      departureDate: f.departureDate,
      pnr: f.pnr || null,
      operatingPnr: f.operatingPnr || null,
      status: f.status,
      purchasePrice: f.purchasePrice ?? null,
      baselinePrice: f.baselinePrice,
      passengers: f.passengers ?? 1,
      currency: f.currency || null,
    }));
}

/** Everything the Inbox shows, for the dashboard and the Public API. */
export function getInboxContents(): InboxContents {
  const emails = inboxEmailsDb.listPending();
  const scheduleChanges: PendingScheduleAlert[] = listPendingScheduleAlerts();
  const settings = settingsDb.get();
  return {
    emails,
    scheduleChanges,
    flights: summarizeActiveFlights(),
    pointsCurrencies: parseConfiguredPointsCurrencies(settings?.pointsCurrencies),
    defaultCurrency: (settings?.currency || 'USD').trim(),
    defaultPassengers: settings?.defaultPassengers ?? 1,
    counts: toCounts(emails.length, scheduleChanges),
  };
}
