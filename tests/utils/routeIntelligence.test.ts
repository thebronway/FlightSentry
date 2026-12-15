import { describe, it, expect } from 'vitest';
import type { PriceHistory, RouteItinerary } from '@/types';
import { selectDiverseItineraries, ensureStopCategoryRepresentation, computeCheckStopPrices, computeStopComparisonMetrics, computeCarrierMatrix } from '@/utils/routeIntelligence';

describe('routeIntelligence: carrierDiversity, stopDiversity & stopMetrics', () => {
  it('guarantees at least one lowest fare per operating carrier before filling remaining slots', () => {
    const itineraries: RouteItinerary[] = [
      { airline: 'NK', flightNumber: '101', price: 100, departureTime: '08:00', stops: 0, isNonstop: true },
      { airline: 'NK', flightNumber: '102', price: 110, departureTime: '10:00', stops: 0, isNonstop: true },
      { airline: 'NK', flightNumber: '103', price: 120, departureTime: '12:00', stops: 0, isNonstop: true },
      { airline: 'DL', flightNumber: '201', price: 250, departureTime: '09:00', stops: 0, isNonstop: true },
      { airline: 'UA', flightNumber: '301', price: 260, departureTime: '11:00', stops: 1, isNonstop: false },
    ];

    const diverse = selectDiverseItineraries(itineraries, 3, true);
    expect(diverse).toHaveLength(3);
    expect(diverse.map((i) => i.airline)).toEqual(['NK', 'DL', 'UA']);
    expect(diverse[0].price).toBe(100);

    const strictPrice = selectDiverseItineraries(itineraries, 3, false);
    expect(strictPrice.map((i) => i.airline)).toEqual(['NK', 'NK', 'NK']);
  });

  it('applies maxLimit independently per stop category so cheaper connecting flights do not crowd out nonstop carriers', () => {
    const itineraries: RouteItinerary[] = [
      { airline: 'AA', flightNumber: '101', price: 274, stops: 1, isNonstop: false },
      { airline: 'AA', flightNumber: '102', price: 274, stops: 1, isNonstop: false },
      { airline: 'AA', flightNumber: '103', price: 294, stops: 1, isNonstop: false },
      { airline: 'B6', flightNumber: '179', price: 315, stops: 1, isNonstop: false },
      { airline: 'UA', flightNumber: '2859', price: 322, stops: 0, isNonstop: true },
      { airline: 'AS', flightNumber: '6', price: 349, stops: 0, isNonstop: true },
      { airline: 'AA', flightNumber: '77', price: 384, stops: 0, isNonstop: true },
    ];

    const selected = ensureStopCategoryRepresentation(itineraries, 3, true);
    const nonstop = selected.filter((i) => i.stops === 0);
    const connecting = selected.filter((i) => i.stops === 1);

    expect(nonstop).toHaveLength(3);
    expect(nonstop.map((i) => i.airline)).toEqual(['UA', 'AS', 'AA']);
    expect(connecting).toHaveLength(3);
    expect(connecting.map((i) => i.airline)).toContain('AA');
    expect(connecting.map((i) => i.airline)).toContain('B6');
  });

  it('preserves itineraries across every departure date in a multi-date flexible window', () => {
    const multiDateItins: RouteItinerary[] = [
      { airline: 'NK', flightNumber: '101', price: 120, departureDate: '2026-12-19', departureTime: '2026-12-19 07:00', stops: 0, isNonstop: true },
      { airline: 'NK', flightNumber: '102', price: 125, departureDate: '2026-12-19', departureTime: '2026-12-19 09:00', stops: 0, isNonstop: true },
      { airline: 'DL', flightNumber: '201', price: 240, departureDate: '2026-12-20', departureTime: '2026-12-20 08:00', stops: 0, isNonstop: true },
      { airline: 'UA', flightNumber: '301', price: 280, departureDate: '2026-12-21', departureTime: '2026-12-21 10:00', stops: 0, isNonstop: true },
    ];

    const selected = ensureStopCategoryRepresentation(multiDateItins, 6, true);
    const datesRepresented = Array.from(new Set(selected.map((i) => i.departureDate))).sort();
    expect(datesRepresented).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
  });

  it('computes per-check and historical nonstop vs with-stops breakdowns', () => {
    const history: PriceHistory[] = [
      {
        id: 1,
        flightId: 10,
        price: 280,
        status: 'Success',
        checkedAt: '2026-12-01T12:00:00.000Z',
        metadata: JSON.stringify([
          { airline: 'DL', price: 320, stops: 0, isNonstop: true },
          { airline: 'UA', price: 280, stops: 1, isNonstop: false },
        ]),
      },
      {
        id: 2,
        flightId: 10,
        price: 260,
        status: 'Success',
        checkedAt: '2026-12-02T12:00:00.000Z',
        metadata: JSON.stringify([
          { airline: 'DL', price: 300, stops: 0, isNonstop: true },
          { airline: 'UA', price: 260, stops: 1, isNonstop: false },
        ]),
      },
    ];

    const single = computeCheckStopPrices(history[0], null);
    expect(single).toEqual({ nonstop: 320, withStops: 280, overall: 280 });

    const metrics = computeStopComparisonMetrics(history, {
      currentPrice: 260,
      baselinePrice: 280,
      purchasePrice: null,
      maxStops: null,
    });

    expect(metrics.hasNonstopData).toBe(true);
    expect(metrics.hasWithStopsData).toBe(true);
    expect(metrics.current).toEqual({ nonstop: 300, withStops: 260, overall: 260 });
    expect(metrics.allTimeLow).toEqual({ nonstop: 300, withStops: 260, overall: 260 });
    expect(metrics.allTimeHigh).toEqual({ nonstop: 320, withStops: 280, overall: 280 });
  });

  it('preserves codeshares and seller provenance in computeCarrierMatrix', () => {
    const history: PriceHistory[] = [
      {
        id: 1,
        flightId: 10,
        price: 540,
        status: 'Success',
        checkedAt: '2026-12-01T12:00:00.000Z',
        metadata: JSON.stringify([
          {
            airline: 'BA',
            flightNumber: '178',
            origin: 'JFK',
            destination: 'LHR',
            price: 540,
            stops: 0,
            isNonstop: true,
            provider: 'kayak',
            bookingProvider: 'British Airways',
            bookingProviderTier: 'airlines',
            codeshares: ['AA6190', 'IB4652'],
          },
        ]),
      },
    ];

    const rows = computeCarrierMatrix(history, 'JFK → LHR');
    expect(rows).toHaveLength(1);
    expect(rows[0].bookingProvider).toBe('British Airways');
    expect(rows[0].bookingProviderTier).toBe('airlines');
    expect(rows[0].codeshares).toEqual(['AA6190', 'IB4652']);
    expect(rows[0].departures?.[0].bookingProvider).toBe('British Airways');
    expect(rows[0].departures?.[0].codeshares).toEqual(['AA6190', 'IB4652']);
  });
});