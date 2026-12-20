import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, Settings } from '@/types';

const mockUpdatePrice = vi.fn();
const mockInsertHistory = vi.fn();
const mockSendDropAlert = vi.fn();
const mockSendIncreaseAlert = vi.fn();

vi.mock('@/db', () => ({
  default: {
    transaction: <T extends (...args: any[]) => any>(fn: T) => fn,
  },
}));

vi.mock('@/db/flights', () => ({
  flightDb: {
    updatePrice: (...args: unknown[]) => mockUpdatePrice(...args),
  },
}));

vi.mock('@/db/history', () => ({
  historyDb: {
    insert: (...args: unknown[]) => mockInsertHistory(...args),
  },
}));

vi.mock('@/services/notifications', () => ({
  sendPriceDropAlert: (...args: unknown[]) => mockSendDropAlert(...args),
  sendPriceIncreaseAlert: (...args: unknown[]) => mockSendIncreaseAlert(...args),
}));

import { evaluatePrice } from '@/services/evaluator';

const baseSettings = {
  id: 1,
  minDropDollar: 20,
  minDropPercent: 10,
  minIncreaseDollar: 50,
  minIncreasePercent: 15,
  notificationsEnabled: 1,
  currency: 'USD',
} as unknown as Settings;

const baseFlight = {
  id: 42,
  searchMode: 'FlightNumber',
  origin: 'DCA',
  destination: 'LAX',
  departureDate: '2026-12-20',
  airline: 'DL',
  flightNumber: '452',
  fareTier: 'Standard',
  cabinClass: 'economy',
  baselinePrice: 300,
  purchasePrice: null,
  targetPrice: null,
  currentPrice: 300,
  minDropDollar: null,
  minDropPercent: null,
  minIncreaseDollar: null,
  minIncreasePercent: null,
  priceTrackingDirection: 'drop',
  disableNotifications: 0,
  status: 'Watching',
  isPaused: 0,
  noRedeye: 0,
  monitorRouteAlternatives: 0,
  isManual: 0,
  nextCheckAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} as Flight;

describe('evaluatePrice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('persists price and history and triggers a drop alert when dollar threshold is met', async () => {
    await evaluatePrice(baseFlight, 275, baseSettings, {
      airline: 'DL',
      flightNumber: '452',
      sourceUsed: 'serpapi',
    });

    expect(mockUpdatePrice).toHaveBeenCalledWith(42, 275);
    expect(mockInsertHistory).toHaveBeenCalledWith(
      42,
      275,
      'Success',
      expect.objectContaining({ airline: 'DL', flightNumber: '452', sourceUsed: 'serpapi' })
    );
    expect(mockSendDropAlert).toHaveBeenCalledTimes(1);
    expect(mockSendIncreaseAlert).not.toHaveBeenCalled();
  });

  it('does not trigger a drop alert when price is not lower than previousPrice', async () => {
    const alreadyDropped: Flight = { ...baseFlight, currentPrice: 260 };
    await evaluatePrice(alreadyDropped, 270, baseSettings);

    expect(mockSendDropAlert).not.toHaveBeenCalled();
  });

  it('respects per-flight dollar override without falling back to global percent rule', async () => {
    const customFlight: Flight = {
      ...baseFlight,
      baselinePrice: 200,
      currentPrice: 200,
      minDropDollar: 50,
      minDropPercent: null,
    };

    // $25 drop (12.5%) would hit global 10% rule, but flight explicitly set $50 override
    await evaluatePrice(customFlight, 175, baseSettings);
    expect(mockSendDropAlert).not.toHaveBeenCalled();

    await evaluatePrice(customFlight, 150, baseSettings);
    expect(mockSendDropAlert).toHaveBeenCalledTimes(1);
  });

  it('triggers drop alert when targetPrice is reached even if below dollar/percent thresholds', async () => {
    const targetFlight: Flight = {
      ...baseFlight,
      baselinePrice: 300,
      currentPrice: 300,
      targetPrice: 295,
      minDropDollar: 50,
    };

    await evaluatePrice(targetFlight, 295, baseSettings);
    expect(mockSendDropAlert).toHaveBeenCalledTimes(1);
  });

  it('triggers surge alert for Watching flights in increase/both mode and blocks surge alerts for Booked flights', async () => {
    const watchingBoth: Flight = {
      ...baseFlight,
      priceTrackingDirection: 'both',
      baselinePrice: 300,
      currentPrice: 300,
    };

    await evaluatePrice(watchingBoth, 360, baseSettings);
    expect(mockSendIncreaseAlert).toHaveBeenCalledTimes(1);
    expect(mockSendDropAlert).not.toHaveBeenCalled();

    vi.clearAllMocks();

    const bookedFlight: Flight = {
      ...watchingBoth,
      status: 'Booked',
      purchasePrice: 300,
    };

    await evaluatePrice(bookedFlight, 380, baseSettings);
    expect(mockSendIncreaseAlert).not.toHaveBeenCalled();
  });

  it('suppresses automated price-drop alerts when a degraded check is compared against a clean baseline while still persisting history', async () => {
    await evaluatePrice(baseFlight, 220, baseSettings, {
      airline: 'DL',
      flightNumber: '452',
      sourceUsed: 'openfarescraper',
      scraperEngine: 'kayak',
      degradedFilters: ['exclude_basic_economy'],
    });

    expect(mockUpdatePrice).toHaveBeenCalledWith(42, 220);
    expect(mockInsertHistory).toHaveBeenCalledWith(
      42,
      220,
      'Success',
      expect.objectContaining({
        degradedFilters: '["exclude_basic_economy"]',
        sourceUsed: 'openfarescraper',
        scraperEngine: 'kayak',
      })
    );
    expect(mockSendDropAlert).not.toHaveBeenCalled();
  });

  it('sends a drop alert when the starting price had the same unapplied filter', async () => {
    await evaluatePrice(baseFlight, 220, baseSettings, {
      degradedFilters: ['exclude_basic_economy'],
      baselineDegradedFilters: ['exclude_basic_economy'],
    });
    expect(mockSendDropAlert).toHaveBeenCalledTimes(1);
  });

  it('suppresses the drop alert when the new price has an additional unapplied filter', async () => {
    await evaluatePrice(baseFlight, 220, baseSettings, {
      degradedFilters: ['exclude_basic_economy', 'checked_bags'],
      baselineDegradedFilters: ['exclude_basic_economy'],
    });
    expect(mockSendDropAlert).not.toHaveBeenCalled();
  });

  it('keeps suppressing degraded drops for booked flights, which compare against the price paid', async () => {
    await evaluatePrice({ ...baseFlight, purchasePrice: 300 }, 220, baseSettings, {
      degradedFilters: ['exclude_basic_economy'],
      baselineDegradedFilters: ['exclude_basic_economy'],
    });
    expect(mockSendDropAlert).not.toHaveBeenCalled();
  });

  it('evaluates booked rebooking drop thresholds strictly against net base airfare (not inflated by nonFareExtrasAmount)', async () => {
    // Receipt was $410 ($350 base airfare + $60 seat upgrade); stored purchasePrice is 350, minDropDollar = 20
    const bookedWithExtras: Flight = {
      ...baseFlight,
      status: 'Booked',
      wasBooked: 1,
      baselinePrice: 350,
      purchasePrice: 350,
      nonFareExtrasAmount: 60,
      currentPrice: 350,
      minDropDollar: 20,
      minDropPercent: 0,
    };

    // Live base fare of $340 is $70 below the $410 gross receipt, but only $10 below the $350 net base airfare -> NO alert
    await evaluatePrice(bookedWithExtras, 340, baseSettings);
    expect(mockSendDropAlert).not.toHaveBeenCalled();

    // Live base fare of $325 is $25 below the $350 net base airfare (>= $20 threshold) -> triggers drop alert
    await evaluatePrice({ ...bookedWithExtras, currentPrice: 340 }, 325, baseSettings);
    expect(mockSendDropAlert).toHaveBeenCalledTimes(1);
  });
});