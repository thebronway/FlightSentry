import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';
import type { Flight, InboxEmailItem } from '@/types';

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
import { historyDb } from '@/db/history';
import { inboxActionsDb } from '@/db/inboxActions';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import { reconcilePendingInboxEmailsForEvent } from '@/services/emailScanner/eventCorrelator';
import {
  acceptScheduleChange,
  applyInboxEmailWithChange,
  countInbox,
  denyInboxEmailWithChange,
  dismissScheduleChange,
  listHandledInboxItems,
  undoInboxAction,
} from '@/services/inbox';

const entry = (flightNumber: string, departs = '14:36') => ({
  airline: 'UA',
  flightNumber,
  origin: 'IAD',
  destination: 'SFO',
  departureTime: `2099-04-01 ${departs}`,
  arrivalTime: '2099-04-01 18:00',
  stops: 0,
  price: 314,
});

function createFlight(overrides: Partial<Flight> = {}): Flight {
  const id = flightDb.create({
    searchMode: 'FlightNumber',
    tripType: 'one_way',
    origin: 'IAD',
    destination: 'SFO',
    departureDate: '2099-04-01',
    departureTime: '14:36',
    arrivalTime: '17:42',
    airline: 'UA',
    flightNumber: '2862',
    fareTier: 'Standard',
    cabinClass: 'economy',
    baselinePrice: 314,
    currentPrice: 314,
    disableNotifications: 0,
    nextCheckAt: '2098-12-27T12:00:00.000Z',
    status: 'Watching',
    isPaused: 0,
    noRedeye: 0,
    monitorRouteAlternatives: 1,
    ...overrides,
  } as Parameters<typeof flightDb.create>[0]);
  return flightDb.getById(id)!;
}

const booked = () => createFlight({ status: 'Booked', purchasePrice: 314, originalPurchasePrice: 314, pnr: 'ABC123' });

const addAlert = (flight: Flight, kind: 'renumbered' | 'retimed' = 'renumbered') =>
  scheduleAlertsDb.insert({
    flightId: flight.id,
    kind,
    previous: entry('2862'),
    suggestion: kind === 'retimed' ? entry('2862', '15:00') : entry('1215'),
    options: kind === 'retimed' ? [] : [entry('1434', '12:35')],
    missCount: 2,
    state: 'pending',
  });

let emailSeq = 0;
function addEmail(flight: Flight | null, overrides: Partial<InboxEmailItem> = {}): number {
  emailSeq += 1;
  return inboxEmailsDb.enqueue({
    accountId: null,
    accountLabel: 'Personal',
    messageId: `msg-${emailSeq}@example.com`,
    emailSubject: 'Your trip',
    emailFrom: 'notifications@united.com',
    emailDate: '2026-12-20T12:00:00.000Z',
    eventType: 'schedule_change',
    dedupeKey: `key-${emailSeq}`,
    pnr: 'ABC123',
    operatingPnr: null,
    airline: 'UA',
    flightNumber: '2862',
    legs: null,
    origin: 'IAD',
    destination: 'SFO',
    tripType: 'one_way',
    departureDate: '2099-04-01',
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
    currency: 'USD',
    isPoints: 0,
    taxesAmount: null,
    taxesCurrency: null,
    transactionDate: '2026-12-20',
    matchedFlightId: flight?.id ?? null,
    confidence: 'high',
    parserSource: 'heuristic',
    ...overrides,
  } as Parameters<typeof inboxEmailsDb.enqueue>[0])!;
}

/** The flight without values that every write changes. */
function stable(id: number) {
  const { updatedAt: _u, nextCheckAt: _n, ...rest } = flightDb.getById(id)! as Flight & { updatedAt?: string };
  return rest;
}

const latest = () => listHandledInboxItems()[0];

beforeEach(() => {
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  initDb(testDb);
});

afterEach(() => {
  testDb.close();
});

describe('undoing Inbox actions', () => {
  it('returns a denied email and its schedule change, which can then be handled another way', () => {
    const flight = createFlight();
    const alertId = addAlert(flight);
    const emailId = addEmail(flight);
    denyInboxEmailWithChange(emailId);
    expect(listHandledInboxItems()).toHaveLength(1);

    const result = undoInboxAction(latest().key);

    expect(result).toEqual({ emailIds: [emailId], scheduleChangeIds: [alertId], flightId: null, deletedFlightId: null });
    expect(countInbox()).toEqual({ emails: 1, scheduleChanges: 1, total: 1 });
    expect(listHandledInboxItems()).toEqual([]);
    applyInboxEmailWithChange(emailId);
    expect(flightDb.getById(flight.id)!.departureTime).toBe('16:05');
  });

  it('switches a flight back and offers the original suggestion again', () => {
    const flight = createFlight();
    const alertId = addAlert(flight);
    const before = stable(flight.id);
    acceptScheduleChange(alertId, { airline: 'UA', flightNumber: '1434' });
    expect(flightDb.getById(flight.id)!.flightNumber).toBe('1434');

    undoInboxAction(latest().key);

    expect(stable(flight.id)).toEqual(before);
    expect(flightDb.getById(flight.id)!.nextCheckAt).toBeTruthy();
    expect(scheduleAlertsDb.getById(alertId)).toMatchObject({ state: 'pending', resolvedAt: null, suggestion: entry('1215') });
  });

  it('resumes a flight after Stop Tracking', () => {
    const flight = createFlight();
    const alertId = addAlert(flight);
    dismissScheduleChange(alertId, { stopTracking: true });
    expect(latest().action).toBe('stopped_tracking');

    undoInboxAction(latest().key);

    expect(flightDb.getById(flight.id)).toMatchObject({ isPaused: 0 });
    expect(flightDb.getById(flight.id)!.nextCheckAt).toBeTruthy();
  });

  it('returns new times closed with Got It', () => {
    const alertId = addAlert(booked(), 'retimed');
    acceptScheduleChange(alertId);
    expect(latest().action).toBe('acknowledged');
    undoInboxAction(latest().key);
    expect(scheduleAlertsDb.getById(alertId)!.state).toBe('pending');
  });

  it('restores a flight changed by an email, removes the history it added and drops edits to the email', () => {
    const flight = booked();
    historyDb.insert(flight.id, 314, 'Booked');
    const before = stable(flight.id);
    const emailId = addEmail(flight);
    applyInboxEmailWithChange(emailId, { departureTime: '16:30', pnr: 'ZZZ999' });
    expect(flightDb.getById(flight.id)).toMatchObject({ departureTime: '16:30', pnr: 'ZZZ999' });
    expect(historyDb.countByFlightId(flight.id)).toBe(2);

    undoInboxAction(latest().key);

    expect(stable(flight.id)).toEqual(before);
    expect(historyDb.countByFlightId(flight.id)).toBe(1);
    expect(inboxEmailsDb.getById(emailId)).toMatchObject({ status: 'pending', departureTime: '16:05', pnr: 'ABC123' });
  });

  it('undoes a rebooking and returns the cancellation email it closed', () => {
    const flight = booked();
    const before = stable(flight.id);
    const cancellationId = addEmail(flight, { eventType: 'cancellation' });
    const rebookId = addEmail(flight, { eventType: 'rebook', price: 250, flightNumber: '1434' });
    applyInboxEmailWithChange(rebookId);
    expect(flightDb.getById(flight.id)!.purchasePrice).toBe(250);
    expect(listHandledInboxItems()).toHaveLength(1);

    const result = undoInboxAction(latest().key);

    expect(result.emailIds.sort()).toEqual([cancellationId, rebookId].sort());
    expect(stable(flight.id)).toEqual(before);
    expect(historyDb.countByFlightId(flight.id)).toBe(0);
  });

  it('turns a booking back into a watched flight, keeping a price found since', () => {
    const flight = createFlight();
    const emailId = addEmail(flight, { eventType: 'new_booking', price: 280 });
    applyInboxEmailWithChange(emailId);
    historyDb.insert(flight.id, 299, 'Success');
    flightDb.updatePrice(flight.id, 299);

    undoInboxAction(latest().key);

    expect(flightDb.getById(flight.id)).toMatchObject({
      status: 'Watching',
      wasBooked: 0,
      purchasePrice: null,
      currentPrice: 299,
    });
    expect(historyDb.getByFlightId(flight.id).map((h) => h.price)).toEqual([299]);
  });

  it('deletes a flight added by an email only when confirmed', () => {
    const emailId = addEmail(null, { eventType: 'new_booking', price: 280 });
    const { flightId } = applyInboxEmailWithChange(emailId);
    const item = latest();
    expect(item).toMatchObject({ action: 'flight_added', undoDeletesFlight: true, undoBlockedReason: null });

    expect(() => undoInboxAction(item.key)).toThrow(/Confirm to continue/);
    expect(flightDb.getById(flightId)).toBeTruthy();

    expect(undoInboxAction(item.key, { deleteFlight: true }).deletedFlightId).toBe(flightId);
    expect(flightDb.getById(flightId)).toBeFalsy();
    expect(inboxEmailsDb.getById(emailId)!.status).toBe('pending');
  });
});

describe('actions that cannot be undone', () => {
  it('lists a deleted flight without Undo', () => {
    applyInboxEmailWithChange(addEmail(createFlight(), { eventType: 'cancellation' }));
    expect(latest()).toMatchObject({ action: 'flight_deleted', undoBlockedReason: expect.stringMatching(/deleted/) });
    expect(() => undoInboxAction(latest().key)).toThrow(/deleted/);
  });

  it('refuses when the user edited the same values, but not when a check updated the times', () => {
    const flight = createFlight();
    acceptScheduleChange(addAlert(flight));
    flightDb.updateScheduleTimes(flight.id, '15:55', '19:01');
    expect(latest().undoBlockedReason).toBeNull();

    flightDb.update(flight.id, { flightNumber: '1600' });
    expect(() => undoInboxAction(latest().key)).toThrow(/changed again/);
    expect(flightDb.getById(flight.id)!.flightNumber).toBe('1600');
  });

  it('refuses when restoring conflicts with a later edit to another field', () => {
    const flight = createFlight();
    const alertId = addAlert(flight);
    dismissScheduleChange(alertId, { stopTracking: true });
    flightDb.update(flight.id, { isManual: 1 });

    expect(() => undoInboxAction(latest().key)).toThrow(/changed again/);
    expect(scheduleAlertsDb.getById(alertId)!.state).toBe('dismissed');
  });

  it('refuses for a flight in the past', () => {
    const flight = createFlight();
    acceptScheduleChange(addAlert(flight));
    flightDb.updateStatus(flight.id, 'Past');
    expect(latest().undoBlockedReason).toMatch(/in the past/);
  });

  it('refuses when a newer copy of the email or schedule change exists', () => {
    const flight = createFlight();
    denyInboxEmailWithChange(addEmail(null, { dedupeKey: 'same' }));
    addEmail(null, { dedupeKey: 'same' });
    expect(latest().undoBlockedReason).toMatch(/newer copy/);

    dismissScheduleChange(addAlert(flight));
    addAlert(flight);
    expect(listHandledInboxItems().find((i) => i.scheduleChange)!.undoBlockedReason).toMatch(/newer schedule change/);
  });

  it('rejects unknown and malformed items', () => {
    expect(() => undoInboxAction('action-999')).toThrow(/no longer/);
    expect(() => undoInboxAction('flights-1')).toThrow(/Invalid/);
  });
});

describe('Inbox History items', () => {
  it('saves nothing when an action fails', () => {
    expect(() => applyInboxEmailWithChange(addEmail(null))).toThrow();
    expect(testDb.prepare('SELECT COUNT(*) AS n FROM inbox_actions').get()).toEqual({ n: 0 });
  });

  it('lists items handled before actions were saved, with Undo only where nothing was applied', () => {
    const flight = createFlight();
    const deniedId = addEmail(null);
    inboxEmailsDb.markDenied(deniedId);
    const appliedId = addEmail(flight);
    inboxEmailsDb.markApplied(appliedId);
    const dismissedId = addAlert(flight);
    scheduleAlertsDb.resolve(dismissedId, 'dismissed');

    const byKey = new Map(listHandledInboxItems().map((i) => [i.key, i]));
    expect(byKey.get(`email-${deniedId}`)!.undoBlockedReason).toBeNull();
    expect(byKey.get(`email-${appliedId}`)).toMatchObject({ action: 'applied', undoBlockedReason: expect.any(String) });
    expect(byKey.get(`alert-${dismissedId}`)!.undoBlockedReason).toBeNull();

    undoInboxAction(`email-${deniedId}`);
    undoInboxAction(`alert-${dismissedId}`);
    expect(countInbox()).toEqual({ emails: 1, scheduleChanges: 1, total: 2 });
    expect(() => undoInboxAction(`email-${appliedId}`)).toThrow(/no longer/);
  });

  it('leaves out emails the scanner closed itself', () => {
    const flight = booked();
    addEmail(flight, { eventType: 'cancellation' });
    reconcilePendingInboxEmailsForEvent('rebook', flight.id);
    expect(inboxEmailsDb.countPending()).toBe(0);
    expect(listHandledInboxItems()).toEqual([]);
  });

  it('drops items after 30 days', () => {
    const old = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();
    const emailId = addEmail(null);
    denyInboxEmailWithChange(emailId);
    const { key } = latest();
    testDb.prepare('UPDATE inbox_actions SET handledAt = ?').run(old);
    testDb.prepare('UPDATE inbox_emails SET resolvedAt = ?').run(old);

    expect(listHandledInboxItems()).toEqual([]);
    expect(() => undoInboxAction(key)).toThrow(/no longer/);
    denyInboxEmailWithChange(addEmail(null));
    expect(inboxActionsDb.getSince('')).toHaveLength(1);
  });
});
