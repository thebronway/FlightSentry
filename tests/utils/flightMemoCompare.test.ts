import { describe, it, expect } from 'vitest';
import type { Flight, Settings } from '@/types';
import {
  areCardDisplaySettingsEqual,
  areFlightRowsEqual,
  reconcileFlightsList,
} from '@/utils/flightMemoCompare';

const makeFlight = (overrides: Partial<Flight> = {}): Flight =>
  ({
    id: 1,
    searchMode: 'Route',
    origin: 'DCA',
    destination: 'LAX',
    departureDate: '2027-06-10',
    airline: 'ALL',
    fareTier: 'Standard',
    cabinClass: 'economy',
    baselinePrice: 300,
    currentPrice: 280,
    disableNotifications: 0,
    nextCheckAt: '2026-12-20T12:00:00.000Z',
    status: 'Watching',
    isPaused: 0,
    noRedeye: 0,
    priceTrackingDirection: 'drop',
    monitorRouteAlternatives: 0,
    isManual: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  } as Flight);

const makeSettings = (overrides: Partial<Settings> = {}): Settings =>
  ({
    id: 1,
    currency: 'USD',
    timeFormat: '12h',
    minDropDollar: 15,
    minDropPercent: 5,
    minIncreaseDollar: 50,
    minIncreasePercent: 10,
    serpApiUsed: 10,
    searchApiUsed: 5,
    openfareScraperUsed: 20,
    ...overrides,
  } as Settings);

describe('flightMemoCompare utilities', () => {
  it('reuses existing Flight references and returns the same array when nothing changed', () => {
    const f1 = makeFlight({ id: 1, currentPrice: 280 });
    const f2 = makeFlight({ id: 2, origin: 'JFK', destination: 'LHR', currentPrice: 540 });
    const prev = [f1, f2];

    const identicalCopy = [makeFlight({ ...f1 }), makeFlight({ ...f2 })];
    const reconciledSame = reconcileFlightsList(prev, identicalCopy);
    expect(reconciledSame).toBe(prev);
    expect(reconciledSame[0]).toBe(f1);
    expect(reconciledSame[1]).toBe(f2);
  });

  it('replaces only mutated Flight rows while preserving references for untouched rows', () => {
    const f1 = makeFlight({ id: 1, currentPrice: 280 });
    const f2 = makeFlight({ id: 2, origin: 'JFK', destination: 'LHR', currentPrice: 540 });
    const prev = [f1, f2];

    const next = [
      makeFlight({ ...f1 }),
      makeFlight({ ...f2, currentPrice: 510, updatedAt: '2026-12-15T10:00:00.000Z' }),
    ];
    const reconciled = reconcileFlightsList(prev, next);

    expect(reconciled).not.toBe(prev);
    expect(reconciled[0]).toBe(f1);
    expect(reconciled[1]).not.toBe(f2);
    expect(reconciled[1].currentPrice).toBe(510);
    expect(areFlightRowsEqual(f2, reconciled[1])).toBe(false);
  });

  it('ignores non-display settings mutations such as quota usage increments', () => {
    const prev = makeSettings({ serpApiUsed: 10, openfareScraperUsed: 20 });
    const quotaTicked = makeSettings({ serpApiUsed: 11, openfareScraperUsed: 21 });
    expect(areCardDisplaySettingsEqual(prev, quotaTicked)).toBe(true);

    const currencyChanged = makeSettings({ currency: 'EUR' });
    expect(areCardDisplaySettingsEqual(prev, currencyChanged)).toBe(false);

    const timeFormatChanged = makeSettings({ timeFormat: '24h' });
    expect(areCardDisplaySettingsEqual(prev, timeFormatChanged)).toBe(false);

    const thresholdChanged = makeSettings({ minDropDollar: 25 });
    expect(areCardDisplaySettingsEqual(prev, thresholdChanged)).toBe(false);
  });
});