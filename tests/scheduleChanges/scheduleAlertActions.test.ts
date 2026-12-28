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
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import {
  acceptScheduleAlert,
  dismissScheduleAlert,
  FlightServiceError,
  listPendingScheduleAlerts,
  undoIgnoreMove,
} from '@/services/flights';
import { trackScheduleChanges } from '@/services/scheduleChanges';
import { formatScheduleChangeAlert } from '@/services/notifications';
import { listDec17, listDec27 } from './fixtures';

function createFlight(overrides: Partial<Flight>): Flight {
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
const missing = (list: RouteItinerary[]) => ({
  price: null,
  status: 'SoldOut' as const,
  notListed: true,
  scheduleList: list,
});

/** Runs the checks that raise an alert for the tracked flight and returns the alert. */
function raiseAlert(flight: Flight) {
  trackScheduleChanges(flight, found(listDec17));
  trackScheduleChanges(flight, missing(listDec27));
  const outcome = trackScheduleChanges(flight, missing(listDec27));
  return { alert: scheduleAlertsDb.getByFlightId(flight.id)[0], outcome };
}

const expectServiceError = (fn: () => unknown, status: number) => {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(FlightServiceError);
    expect((err as FlightServiceError).status).toBe(status);
    return;
  }
  throw new Error('Expected a FlightServiceError');
};

beforeEach(() => {
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  initDb(testDb);
});

afterEach(() => {
  testDb.close();
});

describe('notifications for new alerts', () => {
  it('asks to notify once when an alert is raised', () => {
    const flight = createFlight({});
    const { alert, outcome } = raiseAlert(flight);
    expect(outcome.notifyAlertIds).toEqual([alert.id]);
    expect(trackScheduleChanges(flight, missing(listDec27)).notifyAlertIds).toEqual([]);
  });

  it('asks again when a no-longer-listed flight gains a replacement', () => {
    const flight = createFlight({});
    raiseAlert(flight);
    const withReplacement = [
      ...listDec27,
      { ...listDec27[0], flightNumber: '2900', departureTime: '2027-04-01 14:40', arrivalTime: '2027-04-01 17:45' },
    ];
    const outcome = trackScheduleChanges(flight, missing(withReplacement));
    expect(outcome.notifyAlertIds).toHaveLength(1);
    expect(scheduleAlertsDb.getByFlightId(flight.id)[0].kind).toBe('renumbered');
  });

  it('describes the change, the nearest flights and, for booked flights, the airline\'s rules', () => {
    const flight = createFlight({ status: 'Booked', pnr: 'ABC123' });
    const { alert } = raiseAlert(flight);
    const { title, body, htmlBody } = formatScheduleChangeAlert(flight, alert, {
      appBaseUrl: 'https://flights.example.com',
      currency: 'USD',
      timeFormat: '12h',
    });
    expect(title).toBe('FlightSentry Schedule Change: UA 2862 is no longer listed (2027-04-01)');
    expect(body).toContain('**Was:** UA 2862 · IAD 2:36 PM → SFO 5:42 PM (United');
    expect(body).toContain('• UA 1215 · IAD 3:53 PM → SFO 6:58 PM · $414');
    expect(body).toContain('may let you change or cancel for free');
    expect(body).toContain('https://flights.example.com/dashboard/flights/');
    expect(htmlBody).toContain('UA 2862 is no longer listed');
  });
});

describe('accepting an alert', () => {
  it('switches to the chosen option and keeps the choice on the alert', () => {
    const flight = createFlight({});
    const { alert } = raiseAlert(flight);
    const { flight: updated, alert: accepted } = acceptScheduleAlert(alert.id, { airline: 'UA', flightNumber: '1434' });
    expect(updated.flightNumber).toBe('1434');
    expect(updated.departureTime).toBe('12:35');
    expect(updated.arrivalTime).toBe('15:35');
    expect(accepted.state).toBe('accepted');
    expect(accepted.suggestion?.flightNumber).toBe('1434');
  });

  it('switches to the suggested replacement when no flight is named', () => {
    const flight = createFlight({ flightNumber: '1858' });
    const { alert } = raiseAlert(flight);
    expect(acceptScheduleAlert(alert.id).flight.flightNumber).toBe('1215');
  });

  it('needs a flight when there is no replacement, and only one that was offered', () => {
    const flight = createFlight({});
    const { alert } = raiseAlert(flight);
    expectServiceError(() => acceptScheduleAlert(alert.id), 400);
    expectServiceError(() => acceptScheduleAlert(alert.id, { airline: 'UA', flightNumber: '9999' }), 400);
  });

  it('refuses an alert that was already handled', () => {
    const flight = createFlight({});
    const { alert } = raiseAlert(flight);
    dismissScheduleAlert(alert.id);
    expectServiceError(() => acceptScheduleAlert(alert.id, { airline: 'UA', flightNumber: '1434' }), 409);
    expectServiceError(() => dismissScheduleAlert(alert.id), 409);
    expectServiceError(() => acceptScheduleAlert(99999), 404);
  });
});

describe('pending alerts', () => {
  it('lists alerts with their flight and a matching schedule change email', () => {
    const flight = createFlight({ status: 'Booked' });
    const { alert } = raiseAlert(flight);
    testDb
      .prepare(
        `INSERT INTO inbox_emails (accountId, accountLabel, messageId, eventType, dedupeKey, matchedFlightId, status, createdAt)
         VALUES (NULL, 'me@example.com', 'msg-1', 'schedule_change', 'dedupe-1', ?, 'pending', datetime('now'))`
      )
      .run(flight.id);

    const [pending] = listPendingScheduleAlerts();
    expect(pending.id).toBe(alert.id);
    expect(pending.flight).toMatchObject({ id: flight.id, status: 'Booked', departureDate: '2027-04-01' });
    expect(pending.relatedEmailId).toBeGreaterThan(0);
  });

  it('leaves out flights already flown', () => {
    const flight = createFlight({ status: 'Booked' });
    raiseAlert(flight);
    testDb.prepare(`UPDATE flights SET status = 'Past', nextCheckAt = NULL WHERE id = ?`).run(flight.id);
    expect(listPendingScheduleAlerts()).toEqual([]);
  });
});

describe('undoing an ignore move', () => {
  it('stops ignoring the replacement and does not move the rule again', () => {
    const flight = createFlight({
      searchMode: 'Route',
      airline: 'ALL',
      flightNumber: null,
      destination: 'SFO',
      monitorRouteAlternatives: 0,
      ignoredItineraries: JSON.stringify([{ airline: 'UA', flightNumber: '1858', origin: 'IAD', destination: 'SFO' }]),
    });
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, found(listDec27));
    const [move] = scheduleAlertsDb.getByFlightId(flight.id);

    const { flight: updated } = undoIgnoreMove(move.id);
    expect(JSON.parse(updated.ignoredItineraries!).map((r: { flightNumber: string }) => r.flightNumber)).toEqual(['1858']);

    // The baseline still predates the move, as it would for a missing tracked flight.
    testDb.prepare('DELETE FROM flight_schedule_baselines').run();
    trackScheduleChanges(updated, found(listDec17));
    trackScheduleChanges(updated, found(listDec27));
    expect(JSON.parse(flightDb.getById(flight.id)!.ignoredItineraries!)).toHaveLength(1);
    expectServiceError(() => undoIgnoreMove(move.id), 409);
  });
});
