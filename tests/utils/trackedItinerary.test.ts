import { describe, it, expect } from 'vitest';
import { buildStoredItinerary } from '@/components/convertModal/storedItinerary';
import { buildCandidateKey, buildPairedFlightFields, resolveInitialReturnDetails, validateConnectingLegs } from '@/components/convertModal/convertFlightDetails';
import { parseMonitoredCandidates } from '@/components/convertModal/monitoredCandidates';
import type { Flight, PriceHistory, RouteItinerary } from '@/types';
import { projectHistoryExcludingIgnored } from '@/utils/ignoredItineraries';
import { filterHistoryForStopView } from '@/utils/routeIntelligence';
import { getTrackedTarget } from '@/utils/trackedItinerary';

const alternative: RouteItinerary = { airline: 'UA', flightNumber: '1093', price: 224, stops: 0 };
const tracked: RouteItinerary = { airline: 'AS', flightNumber: '6', price: 264, stops: 0 };
const check = (metadata: RouteItinerary[], values: Partial<PriceHistory> = {}) =>
  ({ id: 1, flightId: 2, status: 'Success', checkedAt: '2027-01-01T00:00:00.000Z', price: 264, airline: 'AS', flightNumber: '6', metadata: JSON.stringify(metadata), ...values }) as PriceHistory;
const trackedTarget = getTrackedTarget({ searchMode: 'FlightNumber', airline: 'AS', flightNumber: '6' });
const view = (record: PriceHistory, target = trackedTarget) =>
  filterHistoryForStopView([record], 'nonstop-only', 0, null, { trackedTarget: target })[0];

describe('tracked flight in recorded checks', () => {
  it('shows the tracked flight instead of the cheapest alternative', () => {
    expect(view(check([alternative, tracked]))).toMatchObject({ price: 264, airline: 'AS', flightNumber: '6' });
    expect(JSON.parse(view(check([alternative, tracked])).metadata!)).toHaveLength(2);
    expect(view(check([alternative, tracked]), null)).toMatchObject({ price: 224, airline: 'UA' });
  });

  it('trusts the recorded fare when the stored list was trimmed, and finds it in earlier route checks', () => {
    expect(view(check([alternative]))).toMatchObject({ price: 264, airline: 'AS' });
    expect(view(check([alternative, tracked], { price: 224, airline: 'UA', flightNumber: '1093' }))).toMatchObject({ price: 264, airline: 'AS' });
    expect(view(check([alternative], { price: 224, airline: 'UA', flightNumber: '1093' }))).toMatchObject({ price: 224, airline: 'UA' });
  });

  it('keeps a connecting tracked flight visible in a nonstop view', () => {
    const row = view(check([alternative, { ...tracked, stops: 1 }, { ...alternative, flightNumber: '9', stops: 1 }]));
    expect(row).toMatchObject({ price: 264, airline: 'AS' });
    expect(JSON.parse(row.metadata!).map((it: RouteItinerary) => it.flightNumber)).toEqual(['1093', '6']);
  });

  it('keeps the tracked fare when alternatives are ignored', () => {
    const cheaper: RouteItinerary = { airline: 'B6', flightNumber: '1', price: 200 };
    const [row] = projectHistoryExcludingIgnored([check([cheaper, alternative, tracked])], [{ airline: 'B6', flightNumber: '1' }], { trackedTarget });
    expect(row).toMatchObject({ price: 264, airline: 'AS' });
  });

  it('tells apart pairs that share an outbound flight', () => {
    const a: RouteItinerary = { ...tracked, returnAirline: 'AS', returnFlightNumber: '7' };
    const b: RouteItinerary = { ...tracked, price: 300, returnAirline: 'AS', returnFlightNumber: '9' };
    const target = getTrackedTarget({ searchMode: 'FlightNumber', tripType: 'round_trip', airline: 'AS', flightNumber: '6', returnAirline: 'AS', returnFlightNumber: '9' });
    expect(view(check([a, b]), target).price).toBe(300);
  });
});

describe('convert window return details', () => {
  const seg = (airline: string, flightNumber: string, origin: string, destination: string) =>
    ({ airline, flightNumber, origin, destination, departureTime: '', arrivalTime: '', durationMinutes: 60 });
  const connecting: RouteItinerary = {
    ...tracked, returnAirline: 'KL', returnFlightNumber: '1654', returnStops: 1,
    returnLegs: [seg('KL', '1654', 'FLR', 'AMS'), seg('KL', '1001', 'AMS', 'LHR')],
  };
  const flight = { tripType: 'round_trip', returnDate: '2027-03-02', searchMode: 'Route' } as Flight;

  it('pre-fills nonstop and connecting returns from the picked option', () => {
    expect(buildPairedFlightFields(tracked)).toEqual({});
    expect(resolveInitialReturnDetails(flight, buildPairedFlightFields(connecting))).toMatchObject({ itineraryType: 'layover', airline: 'KL', legs: [{ destination: 'AMS' }, { destination: 'LHR' }] });
    expect(resolveInitialReturnDetails(flight, { returnAirline: 'BA', returnFlightNumber: '521' })).toMatchObject({ itineraryType: 'nonstop', flightNumber: '521' });
    expect(resolveInitialReturnDetails(flight)).toMatchObject({ airline: '', legs: [] });
  });

  it('fills in the return airports from the picked option, or keeps the watched ones', () => {
    const picked: RouteItinerary = { ...tracked, returnAirline: 'BA', returnFlightNumber: '3280', returnOrigin: 'FLR', returnDestination: 'LCY' };
    expect(resolveInitialReturnDetails(flight, buildPairedFlightFields(picked))).toMatchObject({ returnOrigin: 'FLR', returnDestination: 'LCY' });
    expect(resolveInitialReturnDetails(flight, buildPairedFlightFields(connecting))).toMatchObject({ returnOrigin: 'FLR', returnDestination: 'LHR' });
    expect(resolveInitialReturnDetails({ ...flight, returnDestination: 'LCY' })).toMatchObject({ flightNumber: '', returnOrigin: '', returnDestination: 'LCY' });
    const stored = buildStoredItinerary({ ...flight, searchMode: 'FlightNumber', origin: 'LHR', destination: 'FLR', airline: 'BA', flightNumber: '1', returnAirline: 'BA', returnFlightNumber: '3280', returnDestination: 'LCY' } as Flight);
    expect(stored).toMatchObject({ returnOrigin: 'FLR', returnDestination: 'LCY' });
  });

  it('carries every flight and the date of a one-way layover trip', () => {
    const oneWay: RouteItinerary = {
      airline: 'DL', flightNumber: '1', price: 412, stops: 1, departureTime: '2027-03-05 18:00',
      legs: [seg('DL', '1', 'JFK', 'AMS'), seg('KL', '1023', 'AMS', 'LHR')],
    };
    const fields = buildPairedFlightFields(oneWay);
    expect(fields).toMatchObject({ departureDate: '2027-03-05', legs: [{ flightNumber: '1', destination: 'AMS' }, { airline: 'KL', flightNumber: '1023', destination: 'LHR' }] });
    expect(fields.returnAirline).toBeUndefined();
    const [option] = parseMonitoredCandidates(JSON.stringify([oneWay]));
    expect(buildCandidateKey({ airline: 'DL', flightNumber: '1', ...fields })).toBe(option.key);
  });

  it('keeps the same flight on different dates as separate options', () => {
    const options = parseMonitoredCandidates(JSON.stringify([
      { ...tracked, departureDate: '2027-03-05' }, { ...tracked, price: 240, departureDate: '2027-03-06' },
    ]));
    expect(options.map((o) => [o.departureDate, o.price])).toEqual([['2027-03-06', 240], ['2027-03-05', 264]]);
  });

  it('lists each return of one outbound as its own option and matches the picked one by key', () => {
    const nonstop: RouteItinerary = { ...tracked, price: 280, returnAirline: 'BA', returnFlightNumber: '521' };
    const options = parseMonitoredCandidates(JSON.stringify([connecting, nonstop]));
    expect(options.map((o) => o.key)).toEqual(['AS-6|KL1654+KL1001', 'AS-6|BA-521']);
    expect(buildCandidateKey({ airline: 'AS', flightNumber: '6', ...buildPairedFlightFields(nonstop) })).toBe(options[1].key);
  });

  it('names the return leg that needs fixing', () => {
    const legs = [{ airline: 'KL', flightNumber: '1', origin: 'FLR', destination: 'AMS' }, { airline: '', flightNumber: '', origin: 'AMS', destination: 'LHR' }];
    expect(validateConnectingLegs(legs, 'Return leg')).toMatch(/^Return leg 2: Carrier/);
  });
});
