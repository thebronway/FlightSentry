import { describe, it, expect } from 'vitest';
import type { PriceHistory, RouteItinerary } from '@/types';
import { buildRoundTripOptions, EMPTY_ROUND_TRIP_SELECTION, filterHistoryForRoundTrip, formatRoundTripOption, getLatestRoundTripPairs, matchesRoundTripSelection, resolveRoundTripSelection } from '@/utils/roundTripPairs';

const pair = (out: [string, string, string], ret: [string, string, string], price: number): RouteItinerary => ({
  airline: out[0], flightNumber: out[1], origin: 'LGW', destination: 'FLR', price,
  departureTime: `2027-02-27 ${out[2]}`, arrivalTime: '2027-02-27 23:00', stops: 0, isNonstop: true,
  returnAirline: ret[0], returnFlightNumber: ret[1], returnOrigin: 'FLR', returnDestination: 'LGW',
  returnDepartureTime: `2027-03-02 ${ret[2]}`, returnArrivalTime: '2027-03-02 23:30', returnStops: 0, returnIsNonstop: true,
});
const pairs = [
  pair(['IB', '5783', '14:50'], ['IB', '5784', '18:00'], 159),
  pair(['IB', '5783', '14:50'], ['BA', '3280', '15:20'], 214),
  pair(['BA', '8045', '14:50'], ['BA', '521', '12:20'], 232),
  pair(['BA', '8471', '07:05'], ['BA', '8046', '18:00'], 230),
];
const check = (id: number, checkedAt: string, metadata: RouteItinerary[] | null, status = 'Success') =>
  ({ id, flightId: 1, status, checkedAt, price: 159, metadata: metadata && JSON.stringify(metadata) }) as PriceHistory;
const keyOf = (direction: 'outbound' | 'inbound', flight: string) =>
  buildRoundTripOptions(pairs, direction, EMPTY_ROUND_TRIP_SELECTION).find((o) => o.flights.includes(flight))!.key;

describe('round-trip pair picker', () => {
  it('merges codeshares of one departure and orders choices by time with their lowest price', () => {
    const options = buildRoundTripOptions(pairs, 'outbound', EMPTY_ROUND_TRIP_SELECTION);
    expect(options.map((o) => [o.departureTime, o.flights, o.lowestPrice])).toEqual([
      ['07:05', ['BA 8471'], 230],
      ['14:50', ['IB 5783', 'BA 8045'], 159],
    ]);
    expect(formatRoundTripOption(options[0], '$230')).toBe('7:05 AM LGW→FLR · BA 8471 · from $230');
  });

  it('limits one direction to flights sold with the other choice', () => {
    const selection = { outbound: keyOf('outbound', 'BA 8471'), inbound: null };
    expect(buildRoundTripOptions(pairs, 'inbound', selection).map((o) => [o.departureTime, o.lowestPrice])).toEqual([['18:00', 230]]);
    expect(pairs.filter((it) => matchesRoundTripSelection(it, selection))).toEqual([pairs[3]]);
  });

  it('reads the newest successful check and leaves out ignored flights', () => {
    const history = [
      check(2, '2027-01-02T00:00:00.000Z', pairs),
      check(1, '2027-01-01T00:00:00.000Z', [pairs[0]]),
      check(3, '2027-01-03T00:00:00.000Z', null, 'Failed'),
    ];
    expect(getLatestRoundTripPairs(history)).toHaveLength(4);
    expect(getLatestRoundTripPairs(history, [{ airline: 'IB', flightNumber: '5783' }])).toHaveLength(2);
  });

  it('drops only the choice that is no longer sold', () => {
    const outbound = keyOf('outbound', 'BA 8471');
    const inbound = keyOf('inbound', 'BA 521');
    expect(resolveRoundTripSelection(pairs, { outbound, inbound })).toEqual({ outbound, inbound: null });
    expect(resolveRoundTripSelection(pairs, { outbound: 'gone', inbound })).toEqual({ outbound: null, inbound });
    expect(resolveRoundTripSelection([], { outbound, inbound })).toEqual(EMPTY_ROUND_TRIP_SELECTION);
  });

  it('scopes history to the selected pairs and skips checks without return data', () => {
    const oneWay: RouteItinerary = { airline: 'IB', flightNumber: '5783', price: 100 };
    const history = [check(1, '2027-01-01T00:00:00.000Z', [oneWay]), check(2, '2027-01-02T00:00:00.000Z', pairs)];
    const scoped = filterHistoryForRoundTrip(history, { outbound: keyOf('outbound', 'IB 5783'), inbound: null });
    expect(scoped.map((h) => [h.id, JSON.parse(h.metadata!).length])).toEqual([[2, 3]]);
    expect(filterHistoryForRoundTrip(history, null)).toBe(history);
  });
});
