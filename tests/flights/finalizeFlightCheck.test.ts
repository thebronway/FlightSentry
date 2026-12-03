import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, Settings } from '@/types';

const mockUpdateScheduleTimes = vi.fn();
const mockUpdateNextCheckAt = vi.fn();
const mockInsertHistory = vi.fn();
const mockUpdateSettings = vi.fn();
const mockIncrementApiUsage = vi.fn();
const mockEvaluatePrice = vi.fn();

vi.mock('@/db/flights', () => ({
  flightDb: {
    updateScheduleTimes: (...args: unknown[]) => mockUpdateScheduleTimes(...args),
    updateNextCheckAt: (...args: unknown[]) => mockUpdateNextCheckAt(...args),
  },
}));

vi.mock('@/db/history', () => ({
  historyDb: {
    insert: (...args: unknown[]) => mockInsertHistory(...args),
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

vi.mock('@/utils/queue', () => ({
  calculateNextCheck: () => '2026-12-10T11:00:00.000Z',
}));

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
    expect(mockIncrementApiUsage).toHaveBeenCalledWith('serpapi');
    expect(mockUpdateScheduleTimes).toHaveBeenCalledWith(7, '08:15', '11:05', 0);
    expect(mockEvaluatePrice).toHaveBeenCalledWith(
      baseFlight,
      250,
      baseSettings,
      expect.objectContaining({ airline: 'DL', flightNumber: '452', sourceUsed: 'serpapi' })
    );
    expect(mockUpdateNextCheckAt).toHaveBeenCalledWith(7, '2026-12-10T11:00:00.000Z');
  });
});