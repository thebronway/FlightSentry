import { describe, it, expect } from 'vitest';
import type { Flight } from '@/types';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';

const baseFlight = {
  id: 12,
  searchMode: 'Route',
  origin: 'JFK',
  destination: 'LHR',
  departureDate: '2027-06-10',
  airline: 'ALL',
  fareTier: 'Standard',
  cabinClass: 'economy',
  passengers: 3,
  carryOnBags: 1,
  checkedBags: 0,
  estimateStandardWithBag: 1,
  baselinePrice: 500,
  currentPrice: 450,
  disableNotifications: 0,
  nextCheckAt: '2026-12-20T12:00:00.000Z',
  status: 'Watching',
  isPaused: 0,
  noRedeye: 0,
  priceTrackingDirection: 'drop',
  monitorRouteAlternatives: 0,
  isManual: 0,
  latestStandardFareEstimated: 1,
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
} as Flight;

describe('serializePublicFlightSummary', () => {
  it('serializes passengers, baggage, group totalCurrentPrice, and standardFareEstimated', () => {
    const summary = serializePublicFlightSummary(baseFlight, 'USD');

    expect(summary.passengers).toBe(3);
    expect(summary.carryOnBags).toBe(1);
    expect(summary.checkedBags).toBe(0);
    expect(summary.estimateStandardWithBag).toBe(true);
    expect(summary.currentPrice).toBe(450);
    expect(summary.totalCurrentPrice).toBe(1350);
    expect(summary.standardFareEstimated).toBe(true);
  });

  it('defaults passengers to 1, bags to 0, and standardFareEstimated to false when omitted', () => {
    const legacyFlight = {
      ...baseFlight,
      passengers: undefined,
      carryOnBags: undefined,
      checkedBags: undefined,
      estimateStandardWithBag: undefined,
      latestStandardFareEstimated: null,
    } as Flight;

    const summary = serializePublicFlightSummary(legacyFlight, 'USD');
    expect(summary.passengers).toBe(1);
    expect(summary.carryOnBags).toBe(0);
    expect(summary.checkedBags).toBe(0);
    expect(summary.estimateStandardWithBag).toBe(true);
    expect(summary.totalCurrentPrice).toBe(450);
    expect(summary.nonFareExtrasAmount).toBeNull();
    expect(summary.totalPaidPrice).toBeNull();
    expect(summary.totalGroupPaidPrice).toBeNull();
    expect(summary.standardFareEstimated).toBe(false);
  });

  it('serializes booked nonFareExtrasAmount, totalPaidPrice, totalGroupPaidPrice, and net base-fare priceDelta', () => {
    const bookedWithExtras: Flight = {
      ...baseFlight,
      status: 'Booked',
      wasBooked: 1,
      passengers: 2,
      baselinePrice: 350,
      purchasePrice: 350,
      originalPurchasePrice: 350,
      nonFareExtrasAmount: 60,
      currentPrice: 315,
    };

    const summary = serializePublicFlightSummary(bookedWithExtras, 'USD');
    expect(summary.purchasePrice).toBe(350);
    expect(summary.nonFareExtrasAmount).toBe(60);
    expect(summary.totalPaidPrice).toBe(410);
    expect(summary.totalGroupPaidPrice).toBe(820);
    // Delta evaluated strictly against net base airfare ($315 - $350 = -$35 / -10%)
    expect(summary.priceDelta).toBe(-35);
    expect(summary.priceDeltaPercent).toBe(-10);
  });
});