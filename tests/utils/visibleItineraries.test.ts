import { describe, it, expect } from 'vitest';
import { parseMonitoredCandidates } from '@/components/convertModal/MonitoredFlightCandidates';
import { getCurrentPriceAirline, getOperatingAirlines } from '@/utils/airline';
import { resolveWinningFlexDate } from '@/utils/flexDates';
import { getVisibleLatestItineraries } from '@/utils/visibleItineraries';

const latestMetadata = JSON.stringify([
  { airline: 'AA', flightNumber: '10', price: 300, stops: 1, isNonstop: false, departureDate: '2027-01-09' },
  { airline: 'UA', flightNumber: '20', price: 300, stops: 0, isNonstop: true, departureDate: '2027-01-10' },
  { airline: 'DL', flightNumber: '30', price: 320, stops: 0, isNonstop: true, departureDate: '2027-01-10' },
  { airline: 'B6', flightNumber: '40', price: 250, isNonstop: false, departureDate: '2027-01-09' },
  { airline: 'IB', flightNumber: '50', price: 240, stops: 2, isNonstop: false, departureDate: '2027-01-09' },
]);
const ignoredItineraries = JSON.stringify([{ airline: 'DL', flightNumber: '30' }]);
const codes = (maxStops?: number | null) =>
  getVisibleLatestItineraries({ latestMetadata, ignoredItineraries, maxStops }).map((it) => it.airline);

describe('getVisibleLatestItineraries', () => {
  it('removes ignored flights and flights above maxStops', () => {
    expect(codes(0)).toEqual(['UA']);
    expect(codes(1)).toEqual(['AA', 'UA', 'B6']);
    expect(codes(null)).toEqual(['AA', 'UA', 'B6', 'IB']);
    expect(codes()).toEqual(['AA', 'UA', 'B6', 'IB']);
  });

  it('keeps connecting carriers out of nonstop watch badges, best dates, and conversion suggestions', () => {
    const flight = { searchMode: 'Route' as const, latestMetadata, ignoredItineraries, maxStops: 0, currentPrice: 300 };

    expect(getOperatingAirlines(flight)).toEqual(['UA']);
    expect(getCurrentPriceAirline(flight)).toEqual({ code: 'UA', flightNumber: '20' });
    expect(
      resolveWinningFlexDate({ ...flight, tripType: 'one_way', departureDate: '2027-01-10', departureFlexDays: 1 })?.date
    ).toBe('2027-01-10');
    expect(parseMonitoredCandidates(latestMetadata, ignoredItineraries, 0).map((c) => c.airline)).toEqual(['UA']);
  });
});
