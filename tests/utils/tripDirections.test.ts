import { describe, it, expect } from 'vitest';
import { getUntrackableTripReason } from '@/components/convertModal/convertFlightDetails';
import type { RouteItinerary } from '@/types';
import { buildTripDirections, formatHoursMinutes } from '@/utils/tripDirections';

const seg = (airline: string, flightNumber: string, origin: string, departureTime: string, destination: string, arrivalTime: string) =>
  ({ airline, flightNumber, origin, destination, departureTime, arrivalTime, durationMinutes: 60 });
const overnight: RouteItinerary = {
  airline: 'DL', flightNumber: '1', price: 412, stops: 1, isNonstop: false, layoverAirports: ['AMS'], durationMinutes: 640,
  legs: [
    seg('DL', '1', 'JFK', '2027-03-05 18:00', 'AMS', '2027-03-06 07:10'),
    seg('KL', '1023', 'AMS', '2027-03-06 09:15', 'LHR', '2027-03-06 09:40'),
  ],
};

describe('buildTripDirections', () => {
  it('lists every flight with its layover and days after departure', () => {
    const [trip, ...rest] = buildTripDirections(overnight);
    expect(rest).toEqual([]);
    expect(trip).toMatchObject({ tag: null, date: '2027-03-05', stopsLabel: '1 Stop (AMS)', durationMinutes: 640 });
    expect(trip.legs.map((l) => [l.flightNumber, l.departureDayOffset, l.arrivalDayOffset])).toEqual([['1', 0, 1], ['1023', 1, 1]]);
    expect(trip.layovers).toEqual([{ airport: 'AMS', nextAirport: null, minutes: 125 }]);
  });

  it('shows both directions when only one of them connects', () => {
    const [out, ret] = buildTripDirections({
      ...overnight, returnAirline: 'VS', returnFlightNumber: '3', returnOrigin: 'LHR', returnDestination: 'JFK',
      returnStops: 0, returnDepartureTime: '2027-03-12 11:00', returnArrivalTime: '2027-03-12 14:00',
    });
    expect(out.tag).toBe('OUT');
    expect(ret).toMatchObject({ tag: 'RET', date: '2027-03-12', stopsLabel: 'Nonstop', layovers: [], legs: [{ airline: 'VS', flightNumber: '3', origin: 'LHR' }] });
  });

  it('returns nothing for a nonstop and no length when times are missing', () => {
    expect(buildTripDirections({ airline: 'BA', flightNumber: '1', price: 1, stops: 0 })).toEqual([]);
    expect(buildTripDirections({ airline: 'BA', flightNumber: '1', price: 1, stops: 0 }, { includeNonstop: true })).toMatchObject([{ stopsLabel: 'Nonstop', legs: [{ airline: 'BA', flightNumber: '1' }] }]);
    const untimed = { ...overnight, legs: [seg('DL', '1', 'JFK', '', 'AMS', ''), seg('KL', '1023', 'AMS', '', 'LHR', '')] };
    expect(buildTripDirections(untimed)[0].layovers[0].minutes).toBeNull();
  });

  it('marks a change of airports, which cannot be tracked yet', () => {
    const change = { ...overnight, legs: [seg('DL', '1', 'BOS', '2027-03-05 08:00', 'LGA', '2027-03-05 09:20'), seg('UA', '2', 'EWR', '2027-03-05 13:20', 'SFO', '2027-03-05 16:50')] };
    expect(buildTripDirections(change)[0].layovers[0]).toEqual({ airport: 'LGA', nextAirport: 'EWR', minutes: 240 });
    expect(getUntrackableTripReason(change)).toMatch(/Changes airports/);
    expect(getUntrackableTripReason(overnight)).toBeNull();
  });

  it('formats lengths', () => {
    expect([45, 120, 125].map(formatHoursMinutes)).toEqual(['45m', '2h', '2h 05m']);
  });
});
