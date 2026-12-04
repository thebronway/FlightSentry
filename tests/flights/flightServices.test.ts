import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, Settings } from '@/types';

const mockCreate = vi.fn();
const mockGetById = vi.fn();
const mockUpdate = vi.fn();
const mockUpdateNextCheckAt = vi.fn();
const mockRebook = vi.fn();
const mockInsertHistory = vi.fn();
const mockGetSettings = vi.fn();

vi.mock('@/db', () => ({
  default: {
    transaction: <T extends (...args: any[]) => any>(fn: T) => fn,
  },
}));

vi.mock('@/db/flights', () => ({
  flightDb: {
    create: (...args: unknown[]) => mockCreate(...args),
    getById: (...args: unknown[]) => mockGetById(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    updateNextCheckAt: (...args: unknown[]) => mockUpdateNextCheckAt(...args),
    rebook: (...args: unknown[]) => mockRebook(...args),
  },
}));

vi.mock('@/db/history', () => ({
  historyDb: {
    insert: (...args: unknown[]) => mockInsertHistory(...args),
  },
}));

vi.mock('@/db/settings', () => ({
  settingsDb: {
    get: () => mockGetSettings(),
    incrementApiUsage: vi.fn(),
  },
}));

vi.mock('@/utils/date', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/date')>();
  return {
    ...actual,
    getTodayDateString: () => '2026-12-03',
  };
});

import { createFlight, convertFlightToBooked, rebookFlight, FlightServiceError } from '@/services/flights';

const baseSettings = {
  id: 1,
  currency: 'USD',
  timezone: 'UTC',
  pointsCurrencies: JSON.stringify(['AAdvantage miles']),
  scheduleFarOut: 48,
  scheduleStandard: 24,
  scheduleFinalStretch: 12,
  checkStartTime: '06:00',
} as Settings;

describe('flights service: createFlight, convertFlightToBooked & rebookFlight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSettings.mockReturnValue(baseSettings);
  });

  it('creates a manual points booking with normalized taxes and skips live checks', async () => {
    mockCreate.mockReturnValue(99);
    mockGetById.mockReturnValue({
      id: 99,
      status: 'Booked',
      isManual: 1,
      isPaused: 1,
      currency: 'AAdvantage miles',
      purchasePrice: 25000,
      taxesAmount: 5.6,
      taxesCurrency: 'USD',
    } as Flight);

    const result = await createFlight({
      searchMode: 'FlightNumber',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'AA',
      flightNumber: '452',
      fareTier: 'Standard',
      cabinClass: 'economy',
      purchasePrice: 25000,
      currency: 'AAdvantage miles',
      taxesAmount: 5.6,
      isManual: 1,
    });

    expect(result.initialCheckExecuted).toBe(false);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'Booked',
        isManual: 1,
        isPaused: 1,
        nextCheckAt: null,
        taxesAmount: 5.6,
        taxesCurrency: 'USD',
      })
    );
    expect(mockInsertHistory).toHaveBeenCalledWith(
      99,
      25000,
      'Booked',
      expect.objectContaining({ sourceUsed: 'Price Paid' })
    );
  });

  it('rejects past departure dates in createFlight', async () => {
    await expect(
      createFlight({
        searchMode: 'Route',
        origin: 'DCA',
        destination: 'LAX',
        departureDate: '2026-12-01',
        fareTier: 'Standard',
        cabinClass: 'economy',
        baselinePrice: 300,
        runInitialCheck: false,
      })
    ).rejects.toThrow(FlightServiceError);
  });

  it('converts a Watching flight to Booked and blocks converting Past flights', () => {
    const watchingFlight = {
      id: 15,
      searchMode: 'Route',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'ALL',
      status: 'Watching',
      isPaused: 0,
      isManual: 0,
      baselinePrice: 320,
      currentPrice: 290,
      currency: 'USD',
      disableNotifications: 0,
      noRedeye: 0,
    } as Flight;

    mockGetById
      .mockReturnValueOnce(watchingFlight)
      .mockReturnValueOnce({ ...watchingFlight, status: 'Booked', wasBooked: 1, purchasePrice: 290 })
      .mockReturnValueOnce({ ...watchingFlight, status: 'Booked', wasBooked: 1, purchasePrice: 290 });

    const converted = convertFlightToBooked(15, {
      purchasePrice: 290,
      airline: 'DL',
      flightNumber: '452',
      pnr: 'k9xz4b',
      bookingDate: '2026-12-03',
    });

    expect(converted.status).toBe('Booked');
    expect(mockUpdate).toHaveBeenCalledWith(
      15,
      expect.objectContaining({
        status: 'Booked',
        wasBooked: 1,
        purchasePrice: 290,
        pnr: 'K9XZ4B',
      })
    );
    expect(mockInsertHistory).toHaveBeenCalledWith(
      15,
      290,
      'Booked',
      expect.objectContaining({ sourceUsed: 'Price Paid' })
    );

    mockGetById.mockReturnValueOnce({ ...watchingFlight, status: 'Past' });
    expect(() =>
      convertFlightToBooked(15, { purchasePrice: 290, airline: 'DL', flightNumber: '452' })
    ).toThrow(/Past flights cannot be converted/i);
  });

  it('calculates creditClaimed in rebookFlight and rejects non-booked flights when required', () => {
    const bookedFlight = {
      id: 22,
      status: 'Booked',
      baselinePrice: 400,
      purchasePrice: 350,
      currentPrice: 350,
    } as Flight;

    mockGetById.mockReturnValueOnce(bookedFlight);
    mockRebook.mockReturnValueOnce({ ...bookedFlight, purchasePrice: 295, currentPrice: 295 });

    const res = rebookFlight(22, { newPrice: 295, pnr: 'NEW123' });
    expect(res.previousPurchasePrice).toBe(350);
    expect(res.newPurchasePrice).toBe(295);
    expect(res.creditClaimed).toBe(55);

    mockGetById.mockReturnValueOnce({ ...bookedFlight, status: 'Watching', purchasePrice: null });
    expect(() => rebookFlight(22, { newPrice: 250 })).toThrow(/only be logged on Booked flights/i);
  });
});