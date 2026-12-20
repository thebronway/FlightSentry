import Database from 'better-sqlite3';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';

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

import { settingsDb } from '@/db/settings';
import { importBackupJson } from '@/services/backup';
import { canMakeApiCall } from '@/services/quota';
import { SETTINGS_SECRET_FIELDS } from '@/services/settings/secretMasking';
import { findTrackedItinerary, getTrackedTarget } from '@/utils/trackedItinerary';
import type { Flight, PriceHistory, RouteItinerary } from '@/types';
import { buildTestData } from '../../scripts/test-data/buildTestData';
import { TEST_SCENARIOS } from '../../scripts/test-data/scenarios';

const NOW = new Date('2026-12-19T15:00:00.000Z');
const TODAY = '2026-12-19';

describe('development test data', () => {
  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });

  afterEach(() => {
    testDb.close();
  });

  const restore = () => {
    const payload = buildTestData(NOW);
    const summary = importBackupJson(JSON.parse(JSON.stringify(payload)));
    const flights = testDb.prepare('SELECT * FROM flights ORDER BY id').all() as Flight[];
    const history = testDb.prepare('SELECT * FROM price_history ORDER BY checkedAt, id').all() as PriceHistory[];
    return { payload, summary, flights, history };
  };

  it('restores every flight and price check without dropped fields or warnings', () => {
    const { payload, summary, flights, history } = restore();
    expect(summary.warnings).toEqual([]);
    expect(summary.strippedUnknownFields).toBe(0);
    expect(flights).toHaveLength(TEST_SCENARIOS.length);
    expect(flights.length).toBeGreaterThanOrEqual(60);
    expect(history).toHaveLength(payload.priceHistory!.length);
    expect(testDb.pragma('foreign_key_check')).toEqual([]);
  });

  it('fits well inside the 10 MB restore limit', () => {
    expect(Buffer.byteLength(JSON.stringify(buildTestData(NOW)))).toBeLessThan(8 * 1024 * 1024);
  });

  it('contains no credentials or mailboxes and cannot search, notify or scan email', () => {
    const { payload, summary } = restore();
    expect(summary.secretsImported).toBe(0);
    expect(payload.imapAccounts).toBeUndefined();
    for (const field of SETTINGS_SECRET_FIELDS) {
      expect(payload.settings).not.toHaveProperty(field);
    }
    const settings = settingsDb.get();
    expect(canMakeApiCall(settings)).toBe(false);
    expect(settings.notificationsEnabled).toBe(0);
    expect(settings.emailScannerEnabled).toBe(0);
  });

  it('keeps dates consistent with each status', () => {
    const { flights, history } = restore();
    for (const flight of flights) {
      if (flight.status === 'Past') {
        expect(flight.departureDate < TODAY).toBe(true);
        expect(flight.nextCheckAt).toBeNull();
      } else {
        expect(flight.departureDate >= TODAY).toBe(true);
      }
    }
    expect(history.every((check) => check.checkedAt <= NOW.toISOString())).toBe(true);
  });

  it('moves with the day it is generated and is otherwise repeatable', () => {
    expect(buildTestData(NOW)).toEqual(buildTestData(NOW));
    const later = buildTestData(new Date('2027-03-19T15:00:00.000Z'));
    expect(later.flights![0].departureDate).not.toBe(buildTestData(NOW).flights![0].departureDate);
  });

  it('uses the local day when it is already tomorrow in UTC', () => {
    const lateEvening = new Date('2026-12-20T01:30:00.000Z');
    const leavingToday = buildTestData(lateEvening, 'America/New_York').flights!.find((f) =>
      String(f.notes).includes('leaving today')
    );
    expect(leavingToday!.departureDate).toBe(TODAY);
  });

  it('stores the tracked flight in every automated check of a specific flight', () => {
    const { flights, history } = restore();
    for (const flight of flights.filter((f) => f.searchMode === 'FlightNumber' && f.isManual === 0)) {
      const target = getTrackedTarget(flight)!;
      const checks = history.filter((h) => h.flightId === flight.id && h.status === 'Success');
      expect(checks.length).toBeGreaterThan(0);
      for (const check of checks) {
        const itineraries = JSON.parse(check.metadata!) as RouteItinerary[];
        expect(findTrackedItinerary(itineraries, target)?.price, flight.notes!).toBe(check.price);
      }
    }
  });

  it('matches the current price to the latest check and the paid price to the latest booking', () => {
    const { flights, history } = restore();
    for (const flight of flights) {
      const checks = history.filter((h) => h.flightId === flight.id);
      expect(checks.filter((h) => h.status === 'Success').pop()!.price, flight.notes!).toBe(flight.currentPrice);
      const bookings = checks.filter((h) => h.status === 'Booked');
      expect(bookings.length > 0).toBe(flight.wasBooked === 1);
      if (bookings.length > 0) expect(bookings.pop()!.price).toBe(flight.purchasePrice);
    }
  });

  it('covers the main flight types and check results', () => {
    const { flights, history } = restore();
    const some = (test: (f: Flight) => boolean) => flights.some(test);
    expect(new Set(flights.map((f) => f.status))).toEqual(new Set(['Watching', 'Booked', 'Past']));
    expect(some((f) => f.tripType === 'round_trip' && f.searchMode === 'Route')).toBe(true);
    expect(some((f) => f.tripType === 'round_trip' && Boolean(f.returnLegs))).toBe(true);
    expect(some((f) => (f.departureFlexDays ?? 0) > 0)).toBe(true);
    expect(some((f) => f.currency === 'AAdvantage' && f.isManual === 1)).toBe(true);
    expect(some((f) => f.ignoredItineraries !== '[]')).toBe(true);
    expect(some((f) => (f.arrivalDayOffset ?? 0) > 0)).toBe(true);
    for (const status of ['Success', 'SoldOut', 'Error', 'RateLimited', 'Booked']) {
      expect(history.some((h) => h.status === status), status).toBe(true);
    }
  });
});
