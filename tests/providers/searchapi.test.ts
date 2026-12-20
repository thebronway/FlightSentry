import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight } from '@/types';
import { checkSearchApiPrice } from '@/services/providers/searchapi';

const mockFetch = vi.fn();

const routeWatch = {
  id: 1,
  searchMode: 'Route',
  tripType: 'one_way',
  origin: 'DCA',
  destination: 'LAX',
  departureDate: '2027-03-20',
  airline: '',
  cabinClass: 'economy',
  fareTier: 'Standard',
  passengers: 1,
  carryOnBags: 0,
  checkedBags: 0,
  estimateStandardWithBag: 1,
} as Flight;

const option = (airline: string, number: string, from: string, to: string, date: string) => ({
  price: 250,
  total_duration: 330,
  departure_token: 'token-1',
  flights: [
    {
      airline,
      flight_number: number,
      duration: 330,
      departure_airport: { id: from, date, time: '08:00' },
      arrival_airport: { id: to, date, time: '10:30' },
    },
  ],
});

const respondWith = (...options: ReturnType<typeof option>[]) =>
  new Response(JSON.stringify({ best_flights: options }), { status: 200 });

async function check(overrides: Partial<Flight> = {}) {
  mockFetch.mockClear();
  const result = await checkSearchApiPrice({ ...routeWatch, ...overrides }, 'test-key');
  const [url, init] = mockFetch.mock.calls[0];
  return { result, params: new URL(url).searchParams, init };
}

describe('SearchApi requests', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(async () =>
      respondWith(option('Delta', 'DL 452', 'DCA', 'LAX', '2027-03-20'))
    );
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sends the API key in the Authorization header and never in the URL', async () => {
    const { result, params, init } = await check();
    expect(result).toMatchObject({ status: 'Success', price: 250 });
    expect(init.headers).toEqual({ Authorization: 'Bearer test-key' });
    expect(params.has('api_key')).toBe(false);
  });

  it('also authenticates the return lookup of a specific round trip', async () => {
    mockFetch.mockImplementationOnce(async () =>
      respondWith(option('Delta', 'DL 452', 'DCA', 'LAX', '2027-03-20'))
    );
    mockFetch.mockImplementationOnce(async () =>
      respondWith(option('Delta', 'DL 453', 'LAX', 'DCA', '2027-03-27'))
    );
    const result = await checkSearchApiPrice(
      {
        ...routeWatch,
        searchMode: 'FlightNumber',
        tripType: 'round_trip',
        returnDate: '2027-03-27',
        airline: 'DL',
        flightNumber: '452',
        returnAirline: 'DL',
        returnFlightNumber: '453',
      },
      'test-key'
    );
    expect(result).toMatchObject({ status: 'Success', creditsUsed: 2 });
    const [url, init] = mockFetch.mock.calls[1];
    expect(init.headers).toEqual({ Authorization: 'Bearer test-key' });
    expect(new URL(url).searchParams.get('departure_token')).toBe('token-1');
    expect(url).not.toContain('test-key');
  });

  it('uses the documented filter names and caps the layover at 1,800 minutes', async () => {
    const { params } = await check({
      excludedConnectingAirports: 'ORD, DFW',
      maxTotalDurationMinutes: 600,
      maxLayoverMinutes: 120,
    });
    expect(params.get('excluded_connecting_airports')).toBe('ORD,DFW');
    expect(params.get('max_flight_duration')).toBe('600');
    expect(params.get('layover_duration_max')).toBe('120');
    expect(params.get('show_hidden_flights')).toBe('true');
    expect(params.get('expanded_search')).toBe('true');
    for (const old of ['exclude_conns', 'max_duration', 'show_hidden']) {
      expect(params.has(old)).toBe(false);
    }
    expect((await check({ maxLayoverMinutes: 2400 })).params.get('layover_duration_max')).toBe('1800');
  });

  it('flags international Standard Economy with checked bags, but not the one-bag estimate', async () => {
    const withBag = await check({ destination: 'LHR', checkedBags: 1 });
    expect(withBag.result.degradedFilters).toEqual(['exclude_basic_economy']);

    const estimated = await check({ destination: 'LHR' });
    expect(estimated.params.get('checked_bags')).toBe('1');
    expect(estimated.result.degradedFilters).toBeUndefined();
    expect(estimated.result.standardFareEstimated).toBe(true);

    const notEstimated = await check({ destination: 'LHR', estimateStandardWithBag: 0 });
    expect(notEstimated.result.degradedFilters).toEqual(['exclude_basic_economy']);
  });

  it('excludes Basic Economy without a warning on US and Canadian routes', async () => {
    const { result, params } = await check({ destination: 'YYZ', checkedBags: 1 });
    expect(params.get('exclude_basic_economy')).toBe('true');
    expect(result.degradedFilters).toBeUndefined();
  });
});
