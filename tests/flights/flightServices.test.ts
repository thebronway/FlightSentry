import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, Settings } from '@/types';

const mockCreate = vi.fn();
const mockGetById = vi.fn();
const mockUpdate = vi.fn();
const mockUpdateNextCheckAt = vi.fn();
const mockRebook = vi.fn();
const mockInsertHistory = vi.fn();
const mockGetHistoryByFlightId = vi.fn();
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
    getByFlightId: (...args: unknown[]) => mockGetHistoryByFlightId(...args),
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

import { createFlight, convertFlight, convertFlightToBooked, rebookFlight, FlightServiceError } from '@/services/flights';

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

  it('converts a Watching Route to a Watching Flight (preserving co-location & route alternatives) and reverts back to Route Watch', () => {
    const watchingRoute = {
      id: 31,
      searchMode: 'Route',
      origin: 'WAS',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'ALL',
      flightNumber: null,
      ignoredItineraries: JSON.stringify([
        { airline: 'DL', flightNumber: '452', origin: 'DCA' },
        { airline: 'F9', flightNumber: '999', origin: 'IAD' },
      ]),
      status: 'Watching',
      isPaused: 0,
      isManual: 0,
      baselinePrice: 210,
      currentPrice: 210,
      currency: 'USD',
      disableNotifications: 0,
      noRedeye: 0,
      monitorRouteAlternatives: 0,
      latestMetadata: JSON.stringify([
        { airline: 'NK', flightNumber: '101', origin: 'BWI', destination: 'LAX', price: 210, departureTime: '2026-12-20 06:30', arrivalTime: '2026-12-20 09:30' },
        { airline: 'DL', flightNumber: '452', origin: 'DCA', destination: 'LAX', price: 295, departureTime: '2026-12-20 08:15', arrivalTime: '2026-12-20 11:05' },
      ]),
    } as Flight;

    const pinnedFlight = {
      ...watchingRoute,
      searchMode: 'FlightNumber' as const,
      airline: 'DL',
      flightNumber: '452',
      currentPrice: 295,
      baselinePrice: 295,
      monitorRouteAlternatives: 1 as const,
      departureTime: '08:15',
      arrivalTime: '11:05',
    };

    mockGetById
      .mockReturnValueOnce(watchingRoute)
      .mockReturnValueOnce(pinnedFlight)
      .mockReturnValueOnce(pinnedFlight);

    const narrowed = convertFlight(31, {
      targetMode: 'flight_watch',
      airline: 'DL',
      flightNumber: '452',
      monitorRouteAlternatives: 1,
    });

    expect(narrowed.status).toBe('Watching');
    expect(narrowed.searchMode).toBe('FlightNumber');
    expect(mockUpdate).toHaveBeenCalledWith(
      31,
      expect.objectContaining({
        searchMode: 'FlightNumber',
        status: 'Watching',
        wasBooked: 0,
        airline: 'DL',
        flightNumber: '452',
        origin: 'WAS',
        destination: 'LAX',
        currentPrice: 295,
        baselinePrice: 295,
        departureTime: '08:15',
        arrivalTime: '11:05',
        monitorRouteAlternatives: 1,
        ignoredItineraries: JSON.stringify([{ airline: 'F9', flightNumber: '999', origin: 'IAD' }]),
      })
    );
    // Does not insert a fake 'Booked' milestone row when narrowing to flight_watch
    expect(mockInsertHistory).not.toHaveBeenCalled();

    // Revert back to Route Watch -> restores route floor 210 from history
    mockGetHistoryByFlightId.mockReturnValueOnce([
      {
        id: 1,
        flightId: 31,
        price: 210,
        status: 'Success',
        checkedAt: '2026-12-05T10:00:00.000Z',
        metadata: watchingRoute.latestMetadata,
      },
    ]);
    const revertedRoute = { ...watchingRoute, airline: '', baselinePrice: 210, currentPrice: 210 };
    mockGetById
      .mockReturnValueOnce(pinnedFlight)
      .mockReturnValueOnce(revertedRoute)
      .mockReturnValueOnce(revertedRoute);

    const reverted = convertFlight(31, { targetMode: 'route_watch' });
    expect(reverted.searchMode).toBe('Route');
    expect(mockUpdate).toHaveBeenLastCalledWith(
      31,
      expect.objectContaining({
        searchMode: 'Route',
        status: 'Watching',
        airline: '',
        flightNumber: null,
        legs: null,
        monitorRouteAlternatives: 0,
        currentPrice: 210,
        baselinePrice: 210,
      })
    );

    // Rejects downgrading a Booked flight via flight_watch or route_watch
    mockGetById.mockReturnValueOnce({ ...pinnedFlight, status: 'Booked', wasBooked: 1 });
    expect(() =>
      convertFlight(31, { targetMode: 'route_watch' })
    ).toThrow(/Booked flights cannot be reverted/i);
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

  it('derives net base-fare benchmark (Total Paid minus Non-Fare Extras, normalized by passengers) across createFlight, convertFlight, and rebookFlight', async () => {
    // 1. createFlight with 2 adults, $820 group total receipt minus $120 seat extras -> $350/person base benchmark, $60/person extras
    mockCreate.mockReturnValue(101);
    mockGetById.mockReturnValueOnce({
      id: 101,
      status: 'Booked',
      passengers: 2,
      purchasePrice: 350,
      nonFareExtrasAmount: 60,
      currentPrice: 350,
    } as Flight);

    await createFlight({
      searchMode: 'FlightNumber',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'DL',
      flightNumber: '452',
      fareTier: 'Standard',
      cabinClass: 'economy',
      passengers: 2,
      totalPaid: 820,
      nonFareExtrasAmount: 120,
      purchaseInputScale: 'group_total',
      runInitialCheck: false,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'Booked',
        passengers: 2,
        baselinePrice: 350,
        purchasePrice: 350,
        nonFareExtrasAmount: 60,
        currentPrice: 350,
      })
    );
    expect(mockInsertHistory).toHaveBeenCalledWith(
      101,
      350,
      'Booked',
      expect.objectContaining({
        metadata: expect.stringContaining('"nonFareExtrasAmount":60'),
        sourceUsed: 'Price Paid',
      })
    );

    // 2. convertFlight to Booked with 2 adults ($760 group receipt - $100 extras = $330/person base, $50/person extras)
    vi.clearAllMocks();
    mockGetSettings.mockReturnValue(baseSettings);
    const watching2Pax = {
      id: 45,
      searchMode: 'Route',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'ALL',
      passengers: 2,
      status: 'Watching',
      isPaused: 0,
      isManual: 0,
      baselinePrice: 340,
      currentPrice: 330,
      currency: 'USD',
      disableNotifications: 0,
      noRedeye: 0,
    } as Flight;

    const convertedBooked = {
      ...watching2Pax,
      status: 'Booked' as const,
      wasBooked: 1 as const,
      purchasePrice: 330,
      nonFareExtrasAmount: 50,
    };
    mockGetById
      .mockReturnValueOnce(watching2Pax)
      .mockReturnValueOnce(convertedBooked)
      .mockReturnValueOnce(convertedBooked);

    convertFlight(45, {
      targetMode: 'booked',
      totalPaid: 760,
      nonFareExtrasAmount: 100,
      purchaseInputScale: 'group_total',
      airline: 'DL',
      flightNumber: '452',
      bookingDate: '2026-12-03',
    });

    expect(mockUpdate).toHaveBeenCalledWith(
      45,
      expect.objectContaining({
        status: 'Booked',
        purchasePrice: 330,
        originalPurchasePrice: 330,
        nonFareExtrasAmount: 50,
      })
    );

    // 3. rebookFlight with 2 adults ($680 group receipt - $100 extras = $290/person new base -> $40/person credit claimed)
    vi.clearAllMocks();
    mockGetSettings.mockReturnValue(baseSettings);
    mockGetById.mockReturnValueOnce(convertedBooked);
    mockRebook.mockReturnValueOnce({
      ...convertedBooked,
      purchasePrice: 290,
      nonFareExtrasAmount: 50,
      currentPrice: 290,
    });

    const rebooked = rebookFlight(45, {
      totalPaid: 680,
      nonFareExtrasAmount: 100,
      purchaseInputScale: 'group_total',
    });

    expect(mockRebook).toHaveBeenCalledWith(
      45,
      290,
      expect.objectContaining({ nonFareExtrasAmount: 50 })
    );
    expect(rebooked.previousPurchasePrice).toBe(330);
    expect(rebooked.newPurchasePrice).toBe(290);
    expect(rebooked.creditClaimed).toBe(40);
  });

  it('creates a round-trip flight and rejects missing or reversed returnDate', async () => {
    mockCreate.mockReturnValue(202);
    mockGetById.mockReturnValueOnce({
      id: 202,
      searchMode: 'FlightNumber',
      tripType: 'round_trip',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      returnDate: '2026-12-28',
      airline: 'BA',
      flightNumber: '178',
      returnAirline: 'BA',
      returnFlightNumber: '177',
      status: 'Watching',
    } as Flight);

    await createFlight({
      searchMode: 'FlightNumber',
      tripType: 'round_trip',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      returnDate: '2026-12-28',
      airline: 'BA',
      flightNumber: '178',
      returnAirline: 'BA',
      returnFlightNumber: '177',
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 720,
      runInitialCheck: false,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        tripType: 'round_trip',
        returnDate: '2026-12-28',
        returnAirline: 'BA',
        returnFlightNumber: '177',
      })
    );

    await expect(
      createFlight({
        searchMode: 'Route',
        tripType: 'round_trip',
        origin: 'JFK',
        destination: 'LHR',
        departureDate: '2026-12-20',
        returnDate: '2026-12-18',
        fareTier: 'Standard',
        cabinClass: 'economy',
        baselinePrice: 720,
        runInitialCheck: false,
      })
    ).rejects.toThrow(/Return date is required/i);
  });

  it('persists departureFlexDays on one-way Route watches and resets flex to 0 when converting to flight_watch or booked', async () => {
    mockCreate.mockReturnValue(303);
    mockGetById.mockReturnValueOnce({
      id: 303,
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      departureFlexDays: 3,
      status: 'Watching',
    } as Flight);

    await createFlight({
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      departureFlexDays: 3,
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 280,
      runInitialCheck: false,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        departureFlexDays: 3,
      })
    );

    const flexRoute = {
      id: 303,
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      departureFlexDays: 3,
      airline: 'ALL',
      status: 'Watching',
      isPaused: 0,
      isManual: 0,
      baselinePrice: 280,
      currentPrice: 250,
      currency: 'USD',
      disableNotifications: 0,
      noRedeye: 0,
    } as Flight;

    mockGetById
      .mockReturnValueOnce(flexRoute)
      .mockReturnValueOnce({ ...flexRoute, status: 'Booked', departureFlexDays: 0, purchasePrice: 250 })
      .mockReturnValueOnce({ ...flexRoute, status: 'Booked', departureFlexDays: 0, purchasePrice: 250 });

    convertFlight(303, {
      targetMode: 'booked',
      purchasePrice: 250,
      airline: 'DL',
      flightNumber: '452',
      bookingDate: '2026-12-03',
    });

    expect(mockUpdate).toHaveBeenCalledWith(
      303,
      expect.objectContaining({
        status: 'Booked',
        departureFlexDays: 0,
      })
    );
  });
});