import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight } from '@/types';

const mockGetById = vi.fn();
const mockUpdate = vi.fn();
const mockInsertHistory = vi.fn();
const mockGetHistory = vi.fn();

vi.mock('@/db', () => ({
  default: { transaction: <T extends (...args: any[]) => any>(fn: T) => fn },
}));
vi.mock('@/db/flights', () => ({
  flightDb: {
    getById: (...args: unknown[]) => mockGetById(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
  },
}));
vi.mock('@/db/history', () => ({
  historyDb: {
    insert: (...args: unknown[]) => mockInsertHistory(...args),
    getByFlightId: (...args: unknown[]) => mockGetHistory(...args),
  },
}));
vi.mock('@/db/settings', () => ({
  settingsDb: { get: () => ({ id: 1, currency: 'USD', timezone: 'UTC' }) },
}));
vi.mock('@/utils/date', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/date')>()),
  getTodayDateString: () => '2026-12-03',
}));

import { updateFlight } from '@/services/flights/updateFlight';

const flexWatch = {
  id: 5,
  searchMode: 'Route',
  tripType: 'one_way',
  origin: 'DCA',
  destination: 'LAX',
  departureDate: '2026-12-20',
  departureFlexDays: 1,
  departureFlexDirection: 'both',
  airline: '',
  baselinePrice: 180,
  currentPrice: 190,
  maxStops: null,
  status: 'Watching',
  isPaused: 0,
  isManual: 0,
  nextCheckAt: '2026-12-04T00:00:00.000Z',
} as unknown as Flight;

const fare = (departureDate: string, price: number, stops = 0) => ({
  airline: 'DL',
  flightNumber: '452',
  departureDate,
  price,
  stops,
});
const check = (id: number, ...fares: ReturnType<typeof fare>[]) => ({
  id,
  status: 'Success',
  price: Math.min(...fares.map((f) => f.price)),
  metadata: JSON.stringify(fares),
});

// Newest first, matching historyDb.getByFlightId. Dec 19 is always the cheaper date.
const history = [
  check(3, fare('2026-12-19', 190), fare('2026-12-21', 260), fare('2026-12-21', 150, 1)),
  check(2, fare('2026-12-19', 185), fare('2026-12-21', 300), fare('2026-12-21', 140, 1)),
  check(1, fare('2026-12-19', 180)),
];

const pin = { departureDate: '2026-12-21', departureFlexDays: 0 as const };

describe('updateFlight: pinning a flexible-date watch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetById.mockReturnValue({ ...flexWatch, maxStops: 0 });
    mockGetHistory.mockReturnValue(history);
  });

  it('resets the starting price to the earliest fare recorded for the pinned date, within the stop limit', () => {
    updateFlight(5, { ...pin, baselinePrice: 180 }, { mode: 'replace' });
    expect(mockUpdate).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ baselinePrice: 300, currentPrice: 260, departureFlexDays: 0 })
    );
    expect(mockInsertHistory).not.toHaveBeenCalled();
  });

  it('counts connecting flights when the watch has no stop limit', () => {
    mockGetById.mockReturnValue(flexWatch);
    updateFlight(5, pin, { mode: 'replace' });
    expect(mockUpdate).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ baselinePrice: 140, currentPrice: 150 })
    );
  });

  it('keeps the starting price when the pinned date has no recorded fare', () => {
    updateFlight(5, { ...pin, departureDate: '2026-12-22' }, { mode: 'replace' });
    const saved = mockUpdate.mock.calls[0][1];
    expect(saved.baselinePrice).toBe(180);
    expect(saved).not.toHaveProperty('currentPrice');
  });

  it('keeps the starting price when the watch stays flexible', () => {
    updateFlight(5, { departureFlexDays: 1 }, { mode: 'replace' });
    expect(mockUpdate).toHaveBeenCalledWith(5, expect.objectContaining({ baselinePrice: 180 }));
  });

  it('uses a starting price sent explicitly in an API patch', () => {
    updateFlight(5, { ...pin, baselinePrice: 275 }, { mode: 'patch' });
    expect(mockUpdate).toHaveBeenCalledWith(5, expect.objectContaining({ baselinePrice: 275 }));
  });
});
