import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight } from '@/types';
import { checkFlightPrice } from '@/services/providers/serpapi';
import { checkSearchApiPrice } from '@/services/providers/searchapi';

const mockFetch = vi.fn();

const roundTrip = {
  id: 1,
  searchMode: 'FlightNumber',
  tripType: 'round_trip',
  origin: 'JFK',
  destination: 'LHR',
  departureDate: '2027-03-20',
  returnDate: '2027-03-27',
  airline: 'AA',
  flightNumber: '142',
  returnAirline: 'BA',
  returnFlightNumber: '177',
  cabinClass: 'economy',
  fareTier: 'Standard',
  passengers: 1,
  carryOnBags: 0,
  checkedBags: 0,
  estimateStandardWithBag: 1,
  monitorRouteAlternatives: 0,
} as Flight;

const option = (number: string, price: number, from: string, to: string) => ({
  price,
  total_duration: 420,
  departure_token: `token-${number}`,
  flights: [
    {
      airline: number.startsWith('AA') ? 'American' : 'British Airways',
      flight_number: number,
      duration: 420,
      departure_airport: { id: from, time: '08:00' },
      arrival_airport: { id: to, time: '20:00' },
    },
  ],
});

const respond = (...options: ReturnType<typeof option>[]) => async () =>
  new Response(JSON.stringify({ best_flights: options }), { status: 200 });

const legs = (...carriers: string[]) =>
  JSON.stringify(
    carriers.map((airline, i) => ({
      airline,
      flightNumber: String(100 + i),
      origin: i === 0 ? 'JFK' : 'BOS',
      destination: i === 0 ? 'BOS' : 'LHR',
    }))
  );

describe.each([
  ['SerpAPI', checkFlightPrice, 'include_airlines'],
  ['SearchApi', checkSearchApiPrice, 'included_airlines'],
] as const)('%s: specific round trips', (_name, checkPrice, airlineParam) => {
  const airlinesSent = (call = 0) =>
    new URL(mockFetch.mock.calls[call][0]).searchParams.get(airlineParam);

  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementationOnce(
      respond(option('AA 142', 800, 'JFK', 'LHR'), option('BA 178', 750, 'JFK', 'LHR'))
    );
    mockFetch.mockImplementationOnce(
      respond(option('BA 177', 868, 'LHR', 'JFK'), option('AA 101', 800, 'LHR', 'JFK'))
    );
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('includes both airlines in the first search and stores only the tracked round trip', async () => {
    const result = await checkPrice(roundTrip, 'test-key');
    expect(airlinesSent(0)).toBe('AA,BA');
    expect(airlinesSent(1)).toBeNull();
    expect(result).toMatchObject({ status: 'Success', price: 868, creditsUsed: 2 });
    expect(result.itineraries).toHaveLength(1);
    expect(result.itineraries![0]).toMatchObject({ flightNumber: '142', returnFlightNumber: '177' });
  });

  it('keeps route alternatives when they are monitored, without changing the tracked price', async () => {
    const result = await checkPrice({ ...roundTrip, monitorRouteAlternatives: 1 }, 'test-key');
    expect(airlinesSent()).toBeNull();
    expect(result).toMatchObject({ status: 'Success', price: 868 });
    expect(result.itineraries!.map((it) => [it.flightNumber, it.price, it.returnFlightNumber])).toEqual(
      expect.arrayContaining([
        ['142', 868, '177'],
        ['178', 750, undefined],
      ])
    );
    expect(result.itineraries).toHaveLength(2);
  });

  it('includes every airline of connecting flights in both directions once', async () => {
    await checkPrice(
      { ...roundTrip, legs: legs('AA', 'BA'), returnLegs: legs('BA', 'IB') },
      'test-key'
    );
    expect(airlinesSent()).toBe('AA,BA,IB');
  });

  it('sends only the outbound airline for one-way flights', async () => {
    await checkPrice({ ...roundTrip, tripType: 'one_way', returnDate: null }, 'test-key');
    expect(airlinesSent()).toBe('AA');
  });
});
