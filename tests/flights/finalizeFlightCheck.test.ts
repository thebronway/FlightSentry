import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, Settings } from '@/types';

const mockGetById = vi.fn();
const mockUpdateScheduleTimes = vi.fn();
const mockUpdateNextCheckAt = vi.fn();
const mockInsertHistory = vi.fn();
const mockGetHistory = vi.fn();
const mockUpdateSettings = vi.fn();
const mockIncrementApiUsage = vi.fn();
const mockEvaluatePrice = vi.fn();

vi.mock('@/db/flights', () => ({
  flightDb: {
    getById: (...args: unknown[]) => mockGetById(...args),
    updateScheduleTimes: (...args: unknown[]) => mockUpdateScheduleTimes(...args),
    updateNextCheckAt: (...args: unknown[]) => mockUpdateNextCheckAt(...args),
  },
}));

vi.mock('@/db/history', () => ({
  historyDb: {
    insert: (...args: unknown[]) => mockInsertHistory(...args),
    getByFlightId: (...args: unknown[]) => mockGetHistory(...args),
  },
}));

vi.mock('@/db/settings', () => ({
  settingsDb: {
    update: (...args: unknown[]) => mockUpdateSettings(...args),
    incrementApiUsage: (...args: unknown[]) => mockIncrementApiUsage(...args),
  },
}));

vi.mock('@/services/evaluator', () => ({
  evaluatePrice: (...args: unknown[]) => mockEvaluatePrice(...args),
}));

vi.mock('@/services/scheduleChanges', () => ({
  applyScheduleTracking: async (flight: unknown, result: unknown) => ({ flight, result }),
}));

vi.mock('@/utils/queue', () => ({
  calculateNextCheck: () => '2026-12-10T11:00:00.000Z',
}));

vi.mock('@/services/sourceAlerts', () => ({ recordCheckSource: vi.fn() }));

import { finalizeFlightCheck } from '@/services/flights/finalizeFlightCheck';

const baseFlight = {
  id: 7,
  searchMode: 'FlightNumber',
  origin: 'DCA',
  destination: 'LAX',
  departureDate: '2026-12-20',
  airline: 'DL',
  flightNumber: '452',
  fareTier: 'Standard',
  cabinClass: 'economy',
  baselinePrice: 300,
  currentPrice: 300,
  status: 'Watching',
  isPaused: 0,
  isManual: 0,
} as Flight;

const baseSettings = {
  id: 1,
  timezone: 'America/New_York',
} as Settings;

describe('finalizeFlightCheck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetById.mockReturnValue(baseFlight);
    mockGetHistory.mockReturnValue([]);
  });

  it('passes the starting check\'s unapplied filters to the alert evaluation', async () => {
    mockGetHistory.mockReturnValue([
      { status: 'Success', price: 320, degradedFilters: null },
      { status: 'Success', price: 300, degradedFilters: '["checked_bags"]' },
    ]);

    await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'Success',
      price: 250,
      sourceUsed: 'serpapi',
      degradedFilters: ['checked_bags'],
    });

    expect(mockEvaluatePrice).toHaveBeenCalledWith(
      baseFlight,
      250,
      baseSettings,
      expect.objectContaining({
        degradedFilters: ['checked_bags'],
        baselineDegradedFilters: ['checked_bags'],
      })
    );
  });

  it('does not read history when every filter was applied', async () => {
    await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'Success',
      price: 250,
      sourceUsed: 'serpapi',
    });

    expect(mockGetHistory).not.toHaveBeenCalled();
  });

  it('triggers circuit breaker for metered RateLimited responses without incrementing quota', async () => {
    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'RateLimited',
      price: null,
      sourceUsed: 'serpapi',
    });

    expect(res.rateLimitedCircuitBreaker).toBe(true);
    expect(res.pauseUntil).toBeTruthy();
    expect(mockUpdateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ circuitBreakerUntil: res.pauseUntil })
    );
    expect(mockIncrementApiUsage).not.toHaveBeenCalled();
    expect(mockUpdateNextCheckAt).not.toHaveBeenCalled();
  });

  it('isolates OpenFareScraper RateLimited responses from circuit breaker and quota increment', async () => {
    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'RateLimited',
      price: null,
      sourceUsed: 'openfarescraper',
    });

    expect(res.rateLimitedCircuitBreaker).toBe(false);
    expect(res.nextCheckAt).toBe('2026-12-10T11:00:00.000Z');
    expect(mockUpdateSettings).not.toHaveBeenCalled();
    expect(mockIncrementApiUsage).not.toHaveBeenCalled();
    expect(mockInsertHistory).toHaveBeenCalledWith(
      7,
      300,
      'RateLimited',
      expect.objectContaining({ sourceUsed: 'openfarescraper' })
    );
    expect(mockUpdateNextCheckAt).toHaveBeenCalledWith(7, '2026-12-10T11:00:00.000Z');
  });

  it('increments quota, updates schedule times, evaluates price, and schedules next check on Success', async () => {
    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'Success',
      price: 250,
      sourceUsed: 'serpapi',
      leadingAirline: 'DL',
      leadingFlightNumber: '452',
      matchedDepartureTime: '08:15',
      matchedArrivalTime: '11:05',
      matchedArrivalDayOffset: 0,
    });

    expect(res.rateLimitedCircuitBreaker).toBe(false);
    expect(res.nextCheckAt).toBe('2026-12-10T11:00:00.000Z');
    expect(mockIncrementApiUsage).toHaveBeenCalledWith('serpapi', 1);
    expect(mockUpdateScheduleTimes).toHaveBeenCalledWith(7, '08:15', '11:05', 0, {
      returnDepartureTime: undefined,
      returnArrivalTime: undefined,
      returnArrivalDayOffset: undefined,
    });
    expect(mockEvaluatePrice).toHaveBeenCalledWith(
      baseFlight,
      250,
      baseSettings,
      expect.objectContaining({
        airline: 'DL',
        flightNumber: '452',
        sourceUsed: 'serpapi',
        degradedFilters: [],
      })
    );
    expect(res.degradedFilters).toEqual([]);
    expect(mockUpdateNextCheckAt).toHaveBeenCalledWith(7, '2026-12-10T11:00:00.000Z');
  });

  it('forwards degradedFilters to evaluatePrice and returns them in the check result', async () => {
    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'Success',
      price: 210,
      sourceUsed: 'openfarescraper',
      degradedFilters: ['exclude_basic_economy'],
    });

    expect(res.degradedFilters).toEqual(['exclude_basic_economy']);
    expect(res.standardFareEstimated).toBe(false);
    expect(mockEvaluatePrice).toHaveBeenCalledWith(
      baseFlight,
      210,
      baseSettings,
      expect.objectContaining({
        degradedFilters: ['exclude_basic_economy'],
        standardFareEstimated: false,
        sourceUsed: 'openfarescraper',
      })
    );
  });

  it('forwards standardFareEstimated and scraperEngine to evaluatePrice and returns them in the check result', async () => {
    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'Success',
      price: 540,
      sourceUsed: 'openfarescraper',
      scraperEngine: 'kayak',
      standardFareEstimated: true,
    });

    expect(res.standardFareEstimated).toBe(true);
    expect(res.scraperEngine).toBe('kayak');
    expect(mockEvaluatePrice).toHaveBeenCalledWith(
      baseFlight,
      540,
      baseSettings,
      expect.objectContaining({
        standardFareEstimated: true,
        sourceUsed: 'openfarescraper',
        scraperEngine: 'kayak',
      })
    );
  });

  it('preserves nextCheckAt = null when a flight is paused, switched to manual, or archived mid-check', async () => {
    for (const mutated of [
      { ...baseFlight, isPaused: 1 as const, nextCheckAt: null },
      { ...baseFlight, isManual: 1 as const, isPaused: 1 as const, nextCheckAt: null },
      { ...baseFlight, status: 'Past' as const, nextCheckAt: null },
    ]) {
      vi.clearAllMocks();
      mockGetById.mockReturnValueOnce(mutated);

      const res = await finalizeFlightCheck(baseFlight, baseSettings, {
        status: 'Success',
        price: 260,
        sourceUsed: 'serpapi',
      });

      expect(res.nextCheckAt).toBeNull();
      expect(mockUpdateNextCheckAt).toHaveBeenCalledWith(7, null);
    }
  });

  it('records 2 metered quota credits and return schedule times on two-step round-trip checks', async () => {
    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'Success',
      price: 680,
      sourceUsed: 'serpapi',
      creditsUsed: 2,
      leadingAirline: 'BA',
      leadingFlightNumber: '178',
      matchedDepartureTime: '08:00',
      matchedArrivalTime: '20:05',
      matchedArrivalDayOffset: 0,
      matchedReturnDepartureTime: '13:15',
      matchedReturnArrivalTime: '16:20',
      matchedReturnArrivalDayOffset: 0,
    });

    expect(res.rateLimitedCircuitBreaker).toBe(false);
    expect(mockIncrementApiUsage).toHaveBeenCalledWith('serpapi', 2);
    expect(mockUpdateScheduleTimes).toHaveBeenCalledWith(7, '08:00', '20:05', 0, {
      returnDepartureTime: '13:15',
      returnArrivalTime: '16:20',
      returnArrivalDayOffset: 0,
    });
  });

  it('skips updateNextCheckAt if the flight was deleted while the check was in flight', async () => {
    mockGetById.mockReturnValueOnce(undefined);

    const res = await finalizeFlightCheck(baseFlight, baseSettings, {
      status: 'SoldOut',
      price: null,
      sourceUsed: 'serpapi',
    });

    expect(res.nextCheckAt).toBeNull();
    expect(mockUpdateNextCheckAt).not.toHaveBeenCalled();
  });
});