import { describe, it, expect } from 'vitest';
import { buildCheckCarrierSummaries } from '@/components/priceChart/chartSeriesBuilder';
import type { PriceHistory, RouteItinerary } from '@/types';
import { buildRoundTripSlices, findRecordItinerary, formatStopsLabel } from '@/utils/itinerarySlices';
import { computeCarrierMatrix } from '@/utils/routeIntelligence';

const paired: RouteItinerary = {
  airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', price: 700,
  departureTime: '2027-03-01 20:00', arrivalTime: '2027-03-02 08:00', stops: 0, isNonstop: true,
  returnAirline: 'EI', returnFlightNumber: '105', returnOrigin: 'LGW', returnDestination: 'EWR',
  returnDepartureTime: '10:00', returnArrivalTime: '18:00', returnStops: 1, returnIsNonstop: false,
  returnLayoverAirports: ['DUB'], returnCodeshares: ['AA7985'],
};
const later: RouteItinerary = { ...paired, returnFlightNumber: '107' };
const record = {
  id: 1, flightId: 1, status: 'Success', checkedAt: '2027-01-01T00:00:00.000Z', price: 700,
  airline: 'BA', flightNumber: '178', metadata: JSON.stringify([{ ...paired, price: 900 }, paired]),
} as PriceHistory;

describe('round-trip itinerary slices', () => {
  it('describes both directions with their own airports, dates, offsets, stops, and codeshares', () => {
    const [out, ret] = buildRoundTripSlices(paired, { departureDate: '2027-03-01', returnDate: '2027-03-08' });
    expect(out).toMatchObject({ tag: 'OUT', airline: 'BA', date: '2027-03-01', dayOffset: 1, stopsLabel: 'Nonstop' });
    expect(ret).toMatchObject({
      tag: 'RET', airline: 'EI', flightNumber: '105', origin: 'LGW', destination: 'EWR',
      date: '2027-03-08', dayOffset: 0, stopsLabel: '1 Stop (DUB)', codeshares: ['AA7985'],
    });
  });

  it('returns no slices for one-way itineraries and no label when stops are unknown', () => {
    expect(buildRoundTripSlices({ airline: 'BA', price: 1 })).toEqual([]);
    expect(formatStopsLabel()).toBeNull();
  });

  it('prefers the tracked return flight among equally priced pairings', () => {
    expect(findRecordItinerary(record, [paired, later], { returnFlightNumber: '107' })).toBe(later);
    expect(findRecordItinerary(record, [])).toBeNull();
  });

  it('carries the cheapest paired itinerary into the carrier matrix and chart summaries', () => {
    const [row] = computeCarrierMatrix([record]);
    expect(row.itinerary).toMatchObject({ price: 700, returnFlightNumber: '105' });
    expect(row.departures?.[1].itinerary?.price).toBe(900);
    expect(buildCheckCarrierSummaries([record])[0].BA.itinerary?.price).toBe(700);
  });
});
