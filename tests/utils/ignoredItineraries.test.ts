import Database from 'better-sqlite3';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';
import type { Flight, PriceHistory, RouteItinerary } from '@/types';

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
import { updateFlightIgnoredItineraries } from '@/services/flights';
import { matchAndFilterItineraries } from '@/services/providers/itineraryMatcher';
import { getCurrentPriceAirline, getOperatingAirlines } from '@/utils/airline';
import { isHistoryRecordDirectlyIgnored, isItineraryIgnored, projectHistoryExcludingIgnored } from '@/utils/ignoredItineraries';
import { computeCarrierMatrix, computeStopComparisonMetrics, ensureStopCategoryRepresentation } from '@/utils/routeIntelligence';

describe('ignoredItineraries engine & retroactive recalculation', () => {
  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });

  afterEach(() => {
    testDb.close();
  });

  it('matches exact carrier + flightNumber + physical origin without blocking other airports or flights', () => {
    const rules = [{ airline: 'WN', flightNumber: '402', origin: 'BWI', destination: 'LAX' }];

    expect(
      isItineraryIgnored({ airline: 'WN', flightNumber: '402', origin: 'BWI', destination: 'LAX' }, rules)
    ).toBe(true);

    // Same flight number departing from DCA instead of BWI is NOT ignored
    expect(
      isItineraryIgnored({ airline: 'WN', flightNumber: '402', origin: 'DCA', destination: 'LAX' }, rules)
    ).toBe(false);

    // Connecting itinerary whose first leg is WN 402 from BWI IS ignored
    expect(
      isItineraryIgnored(
        {
          airline: 'WN',
          flightNumber: '402',
          origin: 'BWI',
          destination: 'LAX',
          legs: [
            {
              airline: 'WN',
              flightNumber: '402',
              origin: 'BWI',
              destination: 'MDW',
              departureTime: '07:00',
              arrivalTime: '08:10',
              durationMinutes: 130,
            },
            {
              airline: 'WN',
              flightNumber: '815',
              origin: 'MDW',
              destination: 'LAX',
              departureTime: '09:30',
              arrivalTime: '11:45',
              durationMinutes: 255,
            },
          ],
        },
        rules
      )
    ).toBe(true);
  });

  it('excludes ignored flights from winning matchAndFilterItineraries while preserving audit metadata via stopDiversity', () => {
    const itineraries: RouteItinerary[] = [
      {
        airline: 'WN',
        flightNumber: '402',
        origin: 'BWI',
        destination: 'LAX',
        price: 175,
        departureTime: '2026-12-20 07:00',
        stops: 0,
        isNonstop: true,
      },
      {
        airline: 'DL',
        flightNumber: '452',
        origin: 'DCA',
        destination: 'LAX',
        price: 265,
        departureTime: '2026-12-20 08:15',
        stops: 0,
        isNonstop: true,
      },
      {
        airline: 'UA',
        flightNumber: '901',
        origin: 'IAD',
        destination: 'LAX',
        price: 290,
        departureTime: '2026-12-20 09:30',
        stops: 0,
        isNonstop: true,
      },
    ];

    const routeFlight = {
      id: 1,
      searchMode: 'Route',
      origin: 'WAS',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'ALL',
      ignoredItineraries: JSON.stringify([{ airline: 'WN', flightNumber: '402', origin: 'BWI' }]),
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 265,
      currentPrice: 265,
      disableNotifications: 0,
      nextCheckAt: null,
      status: 'Watching',
      isPaused: 0,
      noRedeye: 0,
      priceTrackingDirection: 'drop',
      monitorRouteAlternatives: 0,
      isManual: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    } as Flight;

    const matched = matchAndFilterItineraries(routeFlight, itineraries, {
      providerLabel: 'TestProvider',
    });

    expect(matched.status).toBe('Success');
    expect(matched.price).toBe(265);
    expect(matched.leadingAirline).toBe('DL');
    expect(matched.leadingFlightNumber).toBe('452');

    // Limit active nonstop slots to 2: DL & UA must both get active slots, while WN 402 is still retained for audit log
    const stored = ensureStopCategoryRepresentation(
      matched.itineraries!,
      2,
      true,
      routeFlight.ignoredItineraries
    );
    expect(stored.map((i) => i.airline)).toEqual(['WN', 'DL', 'UA']);
  });

  it('retroactively recalculates currentPrice, allTimeLow, carrier badges, stopMetrics & carrierMatrix on ignore/unignore', () => {
    const metadata = JSON.stringify([
      { airline: 'WN', flightNumber: '402', origin: 'BWI', destination: 'LAX', price: 175, stops: 0, isNonstop: true },
      { airline: 'DL', flightNumber: '452', origin: 'DCA', destination: 'LAX', price: 265, stops: 0, isNonstop: true },
      { airline: 'UA', flightNumber: '300', origin: 'IAD', destination: 'LAX', price: 240, stops: 1, isNonstop: false },
    ]);

    const flightId = flightDb.create({
      searchMode: 'Route',
      origin: 'WAS',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'ALL',
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 265,
      currentPrice: 175,
      disableNotifications: 0,
      nextCheckAt: '2026-12-10T12:00:00.000Z',
      status: 'Watching',
      isPaused: 0,
      noRedeye: 0,
      priceTrackingDirection: 'drop',
      monitorRouteAlternatives: 0,
      isManual: 0,
    });

    historyDb.insert(flightId, 175, 'Success', {
      airline: 'WN',
      flightNumber: '402',
      metadata,
      sourceUsed: 'serpapi',
      checkedAt: '2026-12-05T12:00:00.000Z',
    });

    // Before ignoring: currentPrice & allTimeLow are 175 (WN)
    const before = flightDb.getById(flightId)!;
    expect(before.currentPrice).toBe(175);
    expect(before.allTimeLow).toBe(175);

    // Ignore WN 402 from BWI -> currentPrice & allTimeLow immediately jump to 240 (UA connecting), WN disappears from carrier badges & matrix
    const afterIgnore = updateFlightIgnoredItineraries(flightId, {
      action: 'add',
      rule: { airline: 'WN', flightNumber: '402', origin: 'BWI' },
    });

    expect(afterIgnore.flight.currentPrice).toBe(240);
    expect(afterIgnore.flight.allTimeLow).toBe(240);
    expect(afterIgnore.flight.allTimeHigh).toBe(240);
    expect(getOperatingAirlines(afterIgnore.flight)).toEqual(['DL', 'UA']);
    expect(getCurrentPriceAirline(afterIgnore.flight)).toEqual({ code: 'UA', flightNumber: '300' });

    const rawHistory: PriceHistory[] = historyDb.getByFlightId(flightId);
    // Raw history row still exists in DB for Recorded Price Checks
    expect(rawHistory).toHaveLength(1);
    expect(rawHistory[0].price).toBe(175);

    const projected = projectHistoryExcludingIgnored(rawHistory, afterIgnore.flight.ignoredItineraries);
    expect(projected).toHaveLength(1);
    expect(projected[0].price).toBe(240);
    expect(projected[0].airline).toBe('UA');

    const matrix = computeCarrierMatrix(rawHistory, 'WAS → LAX', afterIgnore.flight.ignoredItineraries);
    expect(matrix.map((r) => r.airline)).toEqual(['UA', 'DL']);

    const stopMetrics = computeStopComparisonMetrics(rawHistory, afterIgnore.flight);
    expect(stopMetrics.current).toEqual({ nonstop: 265, withStops: 240, overall: 240 });

    // Unignore WN 402 -> restores 175 cleanly
    const afterUnignore = updateFlightIgnoredItineraries(flightId, {
      action: 'remove',
      rule: { airline: 'WN', flightNumber: '402', origin: 'BWI' },
    });
    expect(afterUnignore.flight.currentPrice).toBe(175);
    expect(afterUnignore.flight.allTimeLow).toBe(175);
    expect(getOperatingAirlines(afterUnignore.flight)).toEqual(['DL', 'UA', 'WN']);
  });

  it('formats takeoff and landing times with overnight +1 offset in computeCarrierMatrix', () => {
    const history: PriceHistory[] = [
      {
        id: 10,
        flightId: 1,
        price: 274,
        status: 'Success',
        checkedAt: '2026-12-06T12:00:00.000Z',
        metadata: JSON.stringify([
          {
            airline: 'AS',
            flightNumber: '443',
            origin: 'BWI',
            destination: 'SEA',
            price: 274,
            departureTime: '2026-12-20 08:15',
            arrivalTime: '2026-12-20 11:25',
            stops: 0,
            isNonstop: true,
          },
          {
            airline: 'DL',
            flightNumber: '910',
            origin: 'DCA',
            destination: 'SEA',
            price: 305,
            departureTime: '2026-12-20 21:30',
            arrivalTime: '2026-12-21 05:40',
            stops: 1,
            isNonstop: false,
            layoverAirports: ['MSP'],
          },
        ]),
      },
    ];

    const matrix12h = computeCarrierMatrix(history, 'WAS → SEA', null, '12h', '2026-12-20');
    expect(matrix12h[0].scheduleDetail).toBe('Nonstop · 8:15 AM → 11:25 AM');
    expect(matrix12h[1].scheduleDetail).toBe('1 Stop (MSP) · 9:30 PM → 5:40 AM (+1)');

    const matrix24h = computeCarrierMatrix(history, 'WAS → SEA', null, '24h', '2026-12-20');
    expect(matrix24h[0].scheduleDetail).toBe('Nonstop · 08:15 → 11:25');
    expect(matrix24h[1].scheduleDetail).toBe('1 Stop (MSP) · 21:30 → 05:40 (+1)');
  });

  it('only flags isHistoryRecordDirectlyIgnored when the stored record itself matches an ignore rule', () => {
    const metadata = JSON.stringify([
      { airline: 'AA', flightNumber: '49', origin: 'CDG', destination: 'LAS', price: 593, stops: 1, isNonstop: false },
      { airline: 'WS', flightNumber: '9', origin: 'CDG', destination: 'LAS', price: 574, stops: 1, isNonstop: false },
      { airline: 'F9', flightNumber: '100', origin: 'CDG', destination: 'LAS', price: 420, stops: 1, isNonstop: false },
    ]);

    const storedFlightModeCheck: Pick<PriceHistory, 'status' | 'airline' | 'flightNumber' | 'metadata'> = {
      status: 'Success',
      airline: 'AA',
      flightNumber: '49',
      metadata,
    };

    // Unrelated flight (F9 100) is ignored; AA 49 is NOT ignored
    const unrelatedRules = [{ airline: 'F9', flightNumber: '100', origin: 'CDG', destination: 'LAS' }];
    expect(isHistoryRecordDirectlyIgnored(storedFlightModeCheck, unrelatedRules, 'CDG', 'LAS')).toBe(false);

    // AA 49 itself is ignored
    const directRules = [{ airline: 'AA', flightNumber: '49', origin: 'CDG', destination: 'LAS' }];
    expect(isHistoryRecordDirectlyIgnored(storedFlightModeCheck, directRules, 'CDG', 'LAS')).toBe(true);
  });
});