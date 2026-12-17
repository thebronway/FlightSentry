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
    expect(summary.latestSourceUsed).toBeNull();
    expect(summary.latestScraperEngine).toBeNull();

    const withEngine = serializePublicFlightSummary(
      {
        ...baseFlight,
        latestSourceUsed: 'openfarescraper',
        latestScraperEngine: 'kayak',
      },
      'USD'
    );
    expect(withEngine.latestSourceUsed).toBe('openfarescraper');
    expect(withEngine.latestScraperEngine).toBe('kayak');

    const withLegacyFallback = serializePublicFlightSummary(
      {
        ...baseFlight,
        latestSourceUsed: 'openfarescraper',
        latestScraperEngine: null,
        latestMetadata: JSON.stringify([{ airline: 'BA', price: 450, provider: 'google' }]),
      },
      'USD'
    );
    expect(withLegacyFallback.latestScraperEngine).toBe('google');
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

  it('serializes round-trip fields and return layover airports cleanly', () => {
    const rtFlight: Flight = {
      ...baseFlight,
      searchMode: 'FlightNumber',
      tripType: 'round_trip',
      returnDate: '2027-06-18',
      returnDepartureTime: '13:15',
      returnArrivalTime: '16:20',
      returnArrivalDayOffset: 0,
      airline: 'BA',
      flightNumber: '178',
      returnAirline: 'BA',
      returnFlightNumber: '177',
      pnr: 'AS9999',
      operatingPnr: 'BA1111',
      returnLegs: JSON.stringify([
        { airline: 'BA', flightNumber: '177', origin: 'LHR', destination: 'BOS', pnr: 'BA1111' },
        { airline: 'AA', flightNumber: '210', origin: 'BOS', destination: 'JFK', pnr: 'AA2222' },
      ]),
    };

    const summary = serializePublicFlightSummary(rtFlight, 'USD');
    expect(summary.tripType).toBe('round_trip');
    expect(summary.pnr).toBe('AS9999');
    expect(summary.operatingPnr).toBe('BA1111');
    expect(summary.returnDate).toBe('2027-06-18');
    expect(summary.returnAirline).toBe('BA');
    expect(summary.returnFlightNumber).toBe('177');
    expect(summary.returnDepartureTime).toBe('13:15');
    expect(summary.returnArrivalTime).toBe('16:20');
    expect(summary.returnLegs).toHaveLength(2);
    expect(summary.returnLegs[0].pnr).toBe('BA1111');
    expect(summary.returnLegs[1].pnr).toBe('AA2222');
    expect(summary.returnLayoverAirports).toEqual(['BOS']);
  });

  it('serializes departureFlexDays, flexDateWindow, and winningDepartureDate for flexible route watches', () => {
    const flexFlight: Flight = {
      ...baseFlight,
      searchMode: 'Route',
      tripType: 'one_way',
      departureDate: '2027-06-10',
      departureFlexDays: 2,
      latestMetadata: JSON.stringify([
        { airline: 'DL', flightNumber: '452', price: 490, departureTime: '2027-06-10 08:15' },
        { airline: 'UA', flightNumber: '880', price: 410, departureTime: '2027-06-09 07:30' },
      ]),
    };

    const summary = serializePublicFlightSummary(flexFlight, 'USD');
    expect(summary.departureFlexDays).toBe(2);
    expect(summary.flexDateWindow).toEqual([
      '2027-06-08',
      '2027-06-09',
      '2027-06-10',
      '2027-06-11',
      '2027-06-12',
    ]);
    expect(summary.winningDepartureDate).toBe('2027-06-09');
  });
});