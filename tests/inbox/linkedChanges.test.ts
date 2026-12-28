import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';
import type { Flight, InboxEmailEventType, RouteItinerary } from '@/types';

let testDb: InstanceType<typeof Database>;

vi.mock('@/db', () => ({
  default: new Proxy(
    {},
    {
      get(_target, prop: string | symbol) {
        const val = (testDb as any)[prop];
        return typeof val === 'function' ? val.bind(testDb) : val;
      },
    }
  ),
}));

import { flightDb } from '@/db/flights';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import {
  acceptScheduleChange,
  applyBulkInboxEmailsWithChanges,
  applyInboxEmailWithChange,
  countInbox,
  denyInboxEmailWithChange,
  dismissScheduleChange,
} from '@/services/inbox';
import { trackScheduleChanges } from '@/services/scheduleChanges';
import { listDec17, listDec27 } from '../scheduleChanges/fixtures';

function createFlight(overrides: Partial<Flight> = {}): Flight {
  const id = flightDb.create({
    searchMode: 'FlightNumber',
    tripType: 'one_way',
    origin: 'WAS',
    destination: 'SFO, OAK, SJC',
    departureDate: '2027-04-01',
    airline: 'UA',
    flightNumber: '2862',
    fareTier: 'Standard',
    cabinClass: 'economy',
    baselinePrice: 314,
    currentPrice: 314,
    disableNotifications: 0,
    nextCheckAt: '2026-12-27T12:00:00.000Z',
    status: 'Watching',
    isPaused: 0,
    noRedeye: 0,
    monitorRouteAlternatives: 1,
    ...overrides,
  } as Parameters<typeof flightDb.create>[0]);
  return flightDb.getById(id)!;
}

const found = (list: RouteItinerary[]) => ({ price: 314, status: 'Success' as const, scheduleList: list });
const missing = (list: RouteItinerary[]) => ({ price: null, status: 'SoldOut' as const, notListed: true, scheduleList: list });

/** Price checks find UA 2862 gone and UA 1215 at nearly the same time: a renumbered change. */
function raiseScheduleChange(flight: Flight) {
  trackScheduleChanges(flight, found(listDec17));
  trackScheduleChanges(flight, missing(listDec27));
  trackScheduleChanges(flight, missing(listDec27));
  const pending = scheduleAlertsDb.getPending().filter((a) => a.flightId === flight.id);
  expect(pending).toHaveLength(1);
  return pending[0];
}

function addEmail(flight: Flight | null, eventType: InboxEmailEventType = 'schedule_change'): number {
  return inboxEmailsDb.enqueue({
    accountId: null,
    accountLabel: 'Personal',
    messageId: `msg-${eventType}-${flight?.id ?? 'none'}@example.com`,
    emailSubject: 'Your trip has changed',
    emailFrom: 'notifications@united.com',
    emailDate: '2026-12-20T12:00:00.000Z',
    eventType,
    dedupeKey: `UA|2862|2027-04-01|${eventType}|${flight?.id ?? 'none'}`,
    pnr: 'ABC123',
    operatingPnr: null,
    airline: 'UA',
    flightNumber: '2862',
    legs: null,
    origin: 'IAD',
    destination: 'SFO',
    tripType: 'one_way',
    departureDate: '2027-04-01',
    departureTime: '16:05',
    arrivalTime: '19:10',
    returnDate: null,
    returnDepartureTime: null,
    returnArrivalTime: null,
    returnAirline: null,
    returnFlightNumber: null,
    returnLegs: null,
    cabinClass: 'economy',
    fareTier: 'Standard',
    price: null,
    nonFareExtrasAmount: null,
    currency: null,
    isPoints: 0,
    taxesAmount: null,
    taxesCurrency: null,
    transactionDate: '2026-12-20',
    matchedFlightId: flight?.id ?? null,
    confidence: 'high',
    parserSource: 'heuristic',
  })!;
}

const emailStatus = (id: number) => inboxEmailsDb.getById(id)?.status;
const alertState = (id: number) => scheduleAlertsDb.getById(id)?.state;

beforeEach(() => {
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  initDb(testDb);
});

afterEach(() => {
  testDb.close();
});

describe('Inbox items reported by both an email and a price check', () => {
  it('switching to the replacement also closes the email', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight);
    expect(countInbox().total).toBe(1);

    const result = acceptScheduleChange(alert.id, { airline: 'UA', flightNumber: '1215' });

    expect(result.closedEmailId).toBe(emailId);
    expect(result.flight.flightNumber).toBe('1215');
    expect(emailStatus(emailId)).toBe('denied');
    expect(countInbox()).toEqual({ emails: 0, scheduleChanges: 0, total: 0 });
  });

  it('dismissing closes both, and Stop Tracking also pauses the flight', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight);

    const result = dismissScheduleChange(alert.id, { stopTracking: true });

    expect(result.closedEmailId).toBe(emailId);
    expect(alertState(alert.id)).toBe('dismissed');
    expect(emailStatus(emailId)).toBe('denied');
    expect(flightDb.getById(flight.id)!.isPaused).toBe(1);
  });

  it('dismissing without Stop Tracking leaves the flight running', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);

    expect(dismissScheduleChange(alert.id).closedEmailId).toBeNull();
    expect(flightDb.getById(flight.id)!.isPaused).toBe(0);
  });

  it("applying the email's update closes the schedule change as email_applied", () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight);

    const result = applyInboxEmailWithChange(emailId);

    expect(result.closedScheduleChangeIds).toEqual([alert.id]);
    expect(emailStatus(emailId)).toBe('applied');
    expect(alertState(alert.id)).toBe('email_applied');
    expect(countInbox().total).toBe(0);
  });

  it('applying a cancellation email deletes the flight and its schedule change', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight, 'cancellation');

    const result = applyInboxEmailWithChange(emailId);

    expect(result.closedScheduleChangeIds).toEqual([]);
    expect(flightDb.getById(flight.id)).toBeFalsy();
    expect(scheduleAlertsDb.getById(alert.id)).toBeFalsy();
    expect(countInbox().total).toBe(0);
  });

  it('denying the email also dismisses the schedule change', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight);

    expect(denyInboxEmailWithChange(emailId).closedScheduleChangeIds).toEqual([alert.id]);
    expect(alertState(alert.id)).toBe('dismissed');
    expect(() => denyInboxEmailWithChange(emailId)).toThrow(/already been denied/);
  });

  it('leaves schedule changes alone for a new booking email on the same flight', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight, 'new_booking');

    expect(denyInboxEmailWithChange(emailId).closedScheduleChangeIds).toEqual([]);
    expect(alertState(alert.id)).toBe('pending');
  });

  it('rolls back the email when the schedule change cannot be accepted', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight);

    expect(() => acceptScheduleChange(alert.id, { airline: 'UA', flightNumber: '9999' })).toThrow();
    expect(emailStatus(emailId)).toBe('pending');
    expect(alertState(alert.id)).toBe('pending');
  });

  it('bulk apply reports each email on its own', () => {
    const flight = createFlight();
    const alert = raiseScheduleChange(flight);
    const emailId = addEmail(flight);

    const result = applyBulkInboxEmailsWithChanges([emailId, 9999]);

    expect(result.applied.map((a) => a.emailId)).toEqual([emailId]);
    expect(result.failed).toEqual([{ id: 9999, error: 'Inbox email not found' }]);
    expect(alertState(alert.id)).toBe('email_applied');
  });
});
