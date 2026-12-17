import { describe, it, expect } from 'vitest';
import type { Flight, PriceHistory } from '@/types';
import { computeFlexDateMatrix, expandFlexDateWindow, extractItineraryDepartureDate, formatFlexDateSpan, formatFlexOptionValue, getFlexWindowEndDate, normalizeDepartureFlexDays, parseFlexOptionValue, projectHistoryForFlexDate, resolveEffectiveVerificationDate, resolveWinningFlexDate } from '@/utils/flexDates';

describe('flexDates utilities', () => {
  it('expands ±1 to ±3 day windows and clamps past dates when minDate is provided', () => {
    expect(expandFlexDateWindow('2026-12-20', 0)).toEqual(['2026-12-20']);
    expect(expandFlexDateWindow('2026-12-20', 1)).toEqual([
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
    ]);
    expect(expandFlexDateWindow('2026-12-20', 3)).toEqual([
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
    ]);

    // Clamps out dates earlier than today (2026-12-19)
    expect(expandFlexDateWindow('2026-12-20', 3, { minDate: '2026-12-19' })).toEqual([
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
    ]);

    // Directional windows: -N (before) and +N (after)
    expect(expandFlexDateWindow('2026-12-20', 2, { direction: 'before' })).toEqual([
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(expandFlexDateWindow('2026-12-20', 2, { direction: 'after' })).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
    ]);
    expect(getFlexWindowEndDate('2026-12-20', 2, 'before')).toBe('2026-12-20');
    expect(getFlexWindowEndDate('2026-12-20', 2, 'after')).toBe('2026-12-22');
    expect(formatFlexDateSpan('2026-12-20', 2, { direction: 'before' })).toBe('Dec 18 – Dec 20 (-2d)');
    expect(formatFlexDateSpan('2026-12-20', 2, { direction: 'after' })).toBe('Dec 20 – Dec 22 (+2d)');
    expect(parseFlexOptionValue(formatFlexOptionValue(3, 'before'))).toEqual({
      days: 3,
      direction: 'before',
    });
    expect(parseFlexOptionValue(formatFlexOptionValue(1, 'after'))).toEqual({
      days: 1,
      direction: 'after',
    });
  });

  it('normalizes flex days strictly to one-way Route watches and formats date spans', () => {
    expect(normalizeDepartureFlexDays(3, { tripType: 'one_way', searchMode: 'Route' })).toBe(3);
    expect(normalizeDepartureFlexDays(5, { tripType: 'one_way', searchMode: 'Route' })).toBe(3);
    expect(normalizeDepartureFlexDays(2, { tripType: 'round_trip', searchMode: 'Route' })).toBe(0);
    expect(normalizeDepartureFlexDays(2, { tripType: 'one_way', searchMode: 'FlightNumber' })).toBe(0);
    expect(formatFlexDateSpan('2026-12-20', 2)).toBe('Dec 18 – Dec 22 (±2d)');
  });

  it('extracts departure dates from itinerary fields and resolves the winning flex date', () => {
    expect(
      extractItineraryDepartureDate({ departureTime: '2026-12-19 08:15' }, '2026-12-20')
    ).toBe('2026-12-19');
    expect(
      extractItineraryDepartureDate({ departureDate: '2026-12-21', departureTime: '08:15' }, '2026-12-20')
    ).toBe('2026-12-21');

    const flexFlight = {
      searchMode: 'Route',
      tripType: 'one_way',
      departureDate: '2026-12-20',
      departureFlexDays: 2,
      currentPrice: 215,
      ignoredItineraries: '[]',
      latestMetadata: JSON.stringify([
        { airline: 'DL', flightNumber: '452', price: 295, departureTime: '2026-12-20 08:15' },
        { airline: 'UA', flightNumber: '880', price: 215, departureTime: '2026-12-19 07:30' },
        { airline: 'AA', flightNumber: '112', price: 240, departureTime: '2026-12-21 10:00' },
      ]),
    } as Flight;

    expect(resolveWinningFlexDate(flexFlight)).toEqual({
      date: '2026-12-19',
      price: 215,
      airline: 'UA',
      flightNumber: '880',
    });
    expect(resolveEffectiveVerificationDate(flexFlight)).toBe('2026-12-19');
    expect(
      resolveEffectiveVerificationDate({ ...flexFlight, departureFlexDays: 0 })
    ).toBe('2026-12-20');
  });

  it('projects per-date price history and builds the Date Comparison Matrix', () => {
    const history: PriceHistory[] = [
      {
        id: 1,
        flightId: 10,
        price: 230,
        status: 'Success',
        checkedAt: '2026-12-01T12:00:00.000Z',
        metadata: JSON.stringify([
          { airline: 'DL', flightNumber: '452', price: 260, departureTime: '2026-12-20 08:15', stops: 0, isNonstop: true },
          { airline: 'UA', flightNumber: '880', price: 230, departureTime: '2026-12-19 07:30', stops: 1, isNonstop: false },
        ]),
      },
      {
        id: 2,
        flightId: 10,
        price: 215,
        status: 'Success',
        checkedAt: '2026-12-02T12:00:00.000Z',
        metadata: JSON.stringify([
          { airline: 'DL', flightNumber: '452', price: 245, departureTime: '2026-12-20 08:15', stops: 0, isNonstop: true },
          { airline: 'UA', flightNumber: '880', price: 215, departureTime: '2026-12-19 07:30', stops: 1, isNonstop: false },
        ]),
      },
    ];

    const dec20Only = projectHistoryForFlexDate(history, '2026-12-20', null, '2026-12-20');
    expect(dec20Only).toHaveLength(2);
    expect(dec20Only.map((h) => h.price)).toEqual([260, 245]);

    const matrix = computeFlexDateMatrix(
      history,
      ['2026-12-19', '2026-12-20', '2026-12-21'],
      '2026-12-20'
    );
    expect(matrix).toHaveLength(3);
    expect(matrix[0]).toMatchObject({
      date: '2026-12-19',
      isAnchor: false,
      isCheapest: true,
      currentLowestPrice: 215,
      deltaFromCheapest: 0,
      allTimeLow: 215,
      allTimeHigh: 230,
      bestAirline: 'UA',
    });
    expect(matrix[1]).toMatchObject({
      date: '2026-12-20',
      isAnchor: true,
      isCheapest: false,
      currentLowestPrice: 245,
      deltaFromCheapest: 30,
      allTimeLow: 245,
      allTimeHigh: 260,
      bestAirline: 'DL',
    });
    expect(matrix[2]).toMatchObject({
      date: '2026-12-21',
      hasData: false,
      currentLowestPrice: null,
    });
  });
});