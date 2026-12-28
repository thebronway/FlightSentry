import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';
import type { Flight, RouteItinerary } from '@/types';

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
import { countInbox, getInboxContents } from '@/services/inbox';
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

function raiseScheduleChange(flight: Flight) {
  trackScheduleChanges(flight, found(listDec17));
  trackScheduleChanges(flight, missing(listDec27));
  trackScheduleChanges(flight, missing(listDec27));
}

function addEmail(dedupeKey: string, matchedFlightId: number | null = null): number {
  return Number(
    testDb
      .prepare(
        `INSERT INTO inbox_emails (accountId, accountLabel, messageId, eventType, dedupeKey, matchedFlightId, status, createdAt)
         VALUES (NULL, 'me@example.com', ?, 'schedule_change', ?, ?, 'pending', datetime('now'))`
      )
      .run(`msg-${dedupeKey}`, dedupeKey, matchedFlightId).lastInsertRowid
  );
}

beforeEach(() => {
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  initDb(testDb);
});

afterEach(() => {
  testDb.close();
});

describe('Inbox contents', () => {
  it('is empty with no emails or schedule changes', () => {
    expect(countInbox()).toEqual({ emails: 0, scheduleChanges: 0, total: 0 });
    expect(getInboxContents()).toMatchObject({ emails: [], scheduleChanges: [], counts: { total: 0 } });
  });

  it('counts pending emails and schedule changes together', () => {
    const flight = createFlight();
    raiseScheduleChange(flight);
    const emailId = addEmail('a', flight.id);
    addEmail('b');
    inboxEmailsDb.markDenied(addEmail('c'));

    // Email "a" and the schedule change are for the same flight, so they are one Inbox item.
    expect(countInbox()).toEqual({ emails: 2, scheduleChanges: 1, total: 2 });
    const contents = getInboxContents();
    expect(contents.counts).toEqual(countInbox());
    expect(contents.emails.map((e) => e.dedupeKey).sort()).toEqual(['a', 'b']);
    expect(contents.scheduleChanges).toHaveLength(1);
    expect(contents.scheduleChanges[0].relatedEmailId).toBe(emailId);
  });

  it('leaves flights already flown out of the flights and schedule changes', () => {
    const flown = createFlight();
    raiseScheduleChange(flown);
    testDb.prepare(`UPDATE flights SET status = 'Past', nextCheckAt = NULL WHERE id = ?`).run(flown.id);
    const upcoming = createFlight({ flightNumber: '1434' });

    const contents = getInboxContents();
    expect(contents.scheduleChanges).toEqual([]);
    expect(contents.flights.map((f) => f.id)).toEqual([upcoming.id]);
    expect(countInbox().scheduleChanges).toBe(0);
  });
});
