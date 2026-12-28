import { describe, it, expect } from 'vitest';
import { DEFAULT_PICKER_FILTERS, filterCandidates, PickerFilters } from '@/components/convertModal/flightPicker';
import { parseMonitoredCandidates } from '@/components/convertModal/monitoredCandidates';
import { buildStoredItinerary } from '@/components/convertModal/storedItinerary';
import type { Flight, RouteItinerary } from '@/types';
import { buildTripDirections } from '@/utils/tripDirections';

const seg = (airline: string, flightNumber: string, origin: string, destination: string) =>
  ({ airline, flightNumber, origin, destination, departureTime: '2027-03-05 08:00', arrivalTime: '2027-03-05 10:00', durationMinutes: 120 });
const itineraries: RouteItinerary[] = [
  { airline: 'DL', flightNumber: '1', origin: 'JFK', destination: 'LHR', price: 600, stops: 0, durationMinutes: 420, departureTime: '2027-03-05 21:00', arrivalTime: '2027-03-06 09:00' },
  { airline: 'BA', flightNumber: '112', origin: 'JFK', destination: 'LHR', price: 550, stops: 0, durationMinutes: 410, departureTime: '2027-03-05 18:30' },
  { airline: 'DL', flightNumber: '48', origin: 'JFK', destination: 'LHR', price: 412, stops: 1, durationMinutes: 640, layoverAirports: ['AMS'], departureTime: '2027-03-05 08:00', legs: [seg('DL', '48', 'JFK', 'AMS'), seg('KL', '1023', 'AMS', 'LHR')] },
  { airline: 'UA', flightNumber: '5', origin: 'JFK', destination: 'LHR', price: 380, stops: 2, durationMinutes: 900, departureTime: '2027-03-05 06:00', legs: [seg('UA', '5', 'JFK', 'ORD'), seg('UA', '6', 'ORD', 'IAD'), seg('UA', '918', 'IAD', 'LHR')] },
  { airline: 'AA', flightNumber: '7', origin: 'JFK', destination: 'LHR', price: 300, stops: 1, legs: [seg('AA', '7', 'JFK', 'LGA'), seg('AA', '8', 'EWR', 'LHR')] },
];
const candidates = parseMonitoredCandidates(JSON.stringify(itineraries));
const numbers = (filters: Partial<PickerFilters>) =>
  filterCandidates(candidates, { ...DEFAULT_PICKER_FILTERS, ...filters }).map((c) => c.flightNumber);

describe('convert window flight list', () => {
  it('lists every flight from the latest check, cheapest first', () => {
    expect(numbers({})).toEqual(['7', '5', '48', '112', '1']);
  });

  it('finds flights by number, airline, connecting flight and airport', () => {
    expect(numbers({ query: 'DL 1' })).toEqual(['1']);
    expect(numbers({ query: 'dl1' })).toEqual(['1']);
    expect(numbers({ query: '1023' })).toEqual(['48']);
    expect(numbers({ query: 'british' })).toEqual(['112']);
    expect(numbers({ query: 'delta ams' })).toEqual(['48']);
    expect(numbers({ query: 'iad' })).toEqual(['5']);
    expect(numbers({ query: 'zz9' })).toEqual([]);
  });

  it('filters by stops and date', () => {
    expect(numbers({ stops: 'nonstop' })).toEqual(['112', '1']);
    expect(numbers({ stops: 'one' })).toEqual(['7', '48']);
    expect(numbers({ stops: 'multiple' })).toEqual(['5']);
    expect(numbers({ date: '2027-03-06' })).toEqual([]);
  });

  it('sorts by departure and duration, with unknown durations last', () => {
    expect(numbers({ sort: 'departure', stops: 'nonstop' })).toEqual(['112', '1']);
    expect(numbers({ sort: 'duration' })).toEqual(['112', '1', '48', '5', '7']);
  });

  it('lists a trip that changes airports but does not offer it', () => {
    expect(candidates[0]).toMatchObject({ flightNumber: '7', blockedReason: expect.stringMatching(/airports/) });
    expect(candidates.slice(1).every((c) => c.blockedReason === null)).toBe(true);
    const nonstop = { ...itineraries[4], price: 700, stops: 0, legs: undefined };
    expect(parseMonitoredCandidates(JSON.stringify([itineraries[4], nonstop]))).toHaveLength(2);
  });
});

describe('buildStoredItinerary', () => {
  it('rebuilds a tracked trip with the times that are known', () => {
    const flight = {
      searchMode: 'FlightNumber', tripType: 'one_way', airline: 'DL', flightNumber: '48', origin: 'JFK', destination: 'LHR',
      departureDate: '2027-03-05', departureTime: '18:00', arrivalTime: '09:40', arrivalDayOffset: 1, currentPrice: 412,
      legs: JSON.stringify([{ airline: 'DL', flightNumber: '48', origin: 'JFK', destination: 'AMS' }, { airline: 'KL', flightNumber: '1023', origin: 'AMS', destination: 'LHR' }]),
    } as unknown as Flight;
    const [trip] = buildTripDirections(buildStoredItinerary(flight), { includeNonstop: true });
    expect(trip).toMatchObject({ date: '2027-03-05', stopsLabel: '1 Stop (AMS)' });
    expect(trip.legs).toMatchObject([{ departureTime: '18:00', arrivalTime: '' }, { departureTime: '', arrivalDayOffset: 1 }]);
    expect(trip.layovers[0].minutes).toBeNull();
  });
});
