import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';
import type { Flight, RouteItinerary, Settings } from '@/types';
import type { DataSourceResult } from '@/services/providers/datasource';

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
import { scheduleAlertsDb, scheduleBaselinesDb } from '@/db/scheduleChanges';
import { applyScheduleTracking, trackScheduleChanges } from '@/services/scheduleChanges';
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

const found = (list: RouteItinerary[]): DataSourceResult => ({
  price: 314,
  status: 'Success',
  scheduleList: list,
});

const notListed = (list: RouteItinerary[]): DataSourceResult => ({
  price: null,
  status: 'SoldOut',
  notListed: true,
  scheduleList: list,
});

const alertsOf = (flight: Flight) => scheduleAlertsDb.getByFlightId(flight.id);

beforeEach(() => {
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');
  initDb(testDb);
});

afterEach(() => {
  testDb.close();
});

describe('tracked flight that is no longer listed', () => {
  it('saves the airline\'s flights from the last list where the flight was found', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));
    const baseline = scheduleBaselinesDb.get(flight.id)!;
    expect(baseline.missCount).toBe(0);
    expect(baseline.entries.every((e) => e.airline === 'UA')).toBe(true);
    expect(baseline.entries.some((e) => e.flightNumber === '2862')).toBe(true);
  });

  it('waits for 2 misses in a row, then reports no replacement', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));

    trackScheduleChanges(flight, notListed(listDec27));
    expect(scheduleBaselinesDb.get(flight.id)!.missCount).toBe(1);
    expect(alertsOf(flight)).toHaveLength(0);

    trackScheduleChanges(flight, notListed(listDec27));
    const [alert] = alertsOf(flight);
    expect(alert.kind).toBe('not_listed');
    expect(alert.state).toBe('pending');
    expect(alert.previous.flightNumber).toBe('2862');
    expect(alert.suggestion).toBeNull();
    expect(alert.options.map((o) => o.flightNumber).slice(0, 2)).toEqual(['1215', '1434']);
    expect(alert.missCount).toBe(2);
  });

  it('keeps one alert up to date instead of adding more', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));
    for (let i = 0; i < 4; i++) trackScheduleChanges(flight, notListed(listDec27));
    const alerts = alertsOf(flight);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].missCount).toBe(4);
  });

  it('reports the replacement when the flight was renumbered', () => {
    const flight = createFlight({ flightNumber: '1858' });
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, notListed(listDec27));
    trackScheduleChanges(flight, notListed(listDec27));
    const [alert] = alertsOf(flight);
    expect(alert.kind).toBe('renumbered');
    expect(alert.suggestion?.flightNumber).toBe('1215');
  });

  it('clears the alert when the flight comes back', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, notListed(listDec27));
    trackScheduleChanges(flight, notListed(listDec27));
    trackScheduleChanges(flight, found(listDec17));
    expect(alertsOf(flight)[0].state).toBe('cleared');
    expect(scheduleBaselinesDb.get(flight.id)!.missCount).toBe(0);
  });

  it('resets the miss count when another source finds the flight', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, notListed(listDec27));
    trackScheduleChanges(flight, { price: 320, status: 'Success' });
    expect(scheduleBaselinesDb.get(flight.id)!.missCount).toBe(0);
  });

  it('stays quiet after a dismissal until something changes', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, notListed(listDec27));
    trackScheduleChanges(flight, notListed(listDec27));
    scheduleAlertsDb.resolve(alertsOf(flight)[0].id, 'dismissed');

    trackScheduleChanges(flight, notListed(listDec27));
    expect(alertsOf(flight)).toHaveLength(1);

    const withReplacement = [
      ...listDec27,
      { ...listDec27[0], flightNumber: '2900', departureTime: '2027-04-01 14:40', arrivalTime: '2027-04-01 17:45' },
    ];
    trackScheduleChanges(flight, notListed(withReplacement));
    const [latest] = alertsOf(flight);
    expect(alertsOf(flight)).toHaveLength(2);
    expect(latest.kind).toBe('renumbered');
    expect(latest.suggestion?.flightNumber).toBe('2900');
  });

  it('starts over when the tracked flight or date changes', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, notListed(listDec27));
    const moved = { ...flight, departureDate: '2027-04-02' };
    trackScheduleChanges(moved, notListed(listDec27));
    expect(scheduleBaselinesDb.get(flight.id)!.missCount).toBe(1);
    expect(alertsOf(flight)).toHaveLength(0);
  });

  it('ignores results without a full list', () => {
    const flight = createFlight({});
    trackScheduleChanges(flight, { price: null, status: 'SoldOut' });
    expect(scheduleBaselinesDb.get(flight.id)).toBeNull();
  });
});

describe('retimed flights', () => {
  it('alerts for a booked flight', () => {
    const flight = createFlight({ flightNumber: '1815', status: 'Booked' });
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, found(listDec27));
    const [alert] = alertsOf(flight);
    expect(alert.kind).toBe('retimed');
    expect(alert.previous.departureTime).toBe('2027-04-01 16:45');
    expect(alert.suggestion?.departureTime).toBe('2027-04-01 16:50');
  });

  it('does not alert for a watched flight', () => {
    const flight = createFlight({ flightNumber: '1815' });
    trackScheduleChanges(flight, found(listDec17));
    trackScheduleChanges(flight, found(listDec27));
    expect(alertsOf(flight)).toHaveLength(0);
  });
});

describe('ignored flights that are renumbered', () => {
  const routeWatch = () =>
    createFlight({
      searchMode: 'Route',
      airline: 'ALL',
      flightNumber: null,
      destination: 'SFO',
      monitorRouteAlternatives: 0,
      ignoredItineraries: JSON.stringify([
        { airline: 'UA', flightNumber: '1858', origin: 'IAD', destination: 'SFO' },
        { airline: 'UA', flightNumber: '2862', origin: 'IAD', destination: 'SFO' },
      ]),
    });

  it('also ignores the replacement, keeps the old rule, and records the move once', () => {
    const flight = routeWatch();
    trackScheduleChanges(flight, found(listDec17));
    const outcome = trackScheduleChanges(flight, found(listDec27));
    expect(outcome.ignoreRulesChanged).toBe(true);

    const rules = JSON.parse(flightDb.getById(flight.id)!.ignoredItineraries!);
    expect(rules.map((r: { flightNumber: string }) => r.flightNumber)).toEqual(['1858', '2862', '1215']);

    const [alert] = alertsOf(flight);
    expect(alert.kind).toBe('ignore_moved');
    expect(alert.state).toBe('applied');
    expect(alert.previous.flightNumber).toBe('1858');
    expect(alert.suggestion?.flightNumber).toBe('1215');

    trackScheduleChanges(flightDb.getById(flight.id)!, found(listDec27));
    expect(alertsOf(flight)).toHaveLength(1);
  });

  it('works out the lowest price again without the replacement', async () => {
    const flight = routeWatch();
    trackScheduleChanges(flight, found(listDec17));
    const cheap1215 = listDec27.map((it) => (it.flightNumber === '1215' ? { ...it, price: 99 } : it));
    const { result } = await applyScheduleTracking(flight, {
      price: 99,
      status: 'Success',
      leadingAirline: 'UA',
      leadingFlightNumber: '1215',
      scheduleList: cheap1215,
    }, { notificationsEnabled: 0 } as Settings);
    expect(result.price).toBe(299);
    expect(result.leadingAirline).toBe('AS');
  });

  it('leaves rules alone when nothing was renumbered', () => {
    const flight = routeWatch();
    trackScheduleChanges(flight, found(listDec17));
    expect(trackScheduleChanges(flight, found(listDec17)).ignoreRulesChanged).toBe(false);
    expect(alertsOf(flight)).toHaveLength(0);
  });
});
