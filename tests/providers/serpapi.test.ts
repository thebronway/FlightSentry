import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight } from '@/types';
import { checkFlightPrice } from '@/services/providers/serpapi';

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

const response = {
  best_flights: [
    {
      price: 250,
      total_duration: 330,
      flights: [
        {
          airline: 'Delta',
          flight_number: 'DL 452',
          duration: 330,
          departure_airport: { id: 'DCA', time: '2027-03-20 08:00' },
          arrival_airport: { id: 'LAX', time: '2027-03-20 10:30' },
        },
      ],
    },
  ],
};

async function check(overrides: Partial<Flight> = {}) {
  const result = await checkFlightPrice({ ...routeWatch, ...overrides }, 'test-key');
  const params = new URL(mockFetch.mock.calls[0][0]).searchParams;
  return { result, params };
}

describe('SerpAPI requests', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(async () => new Response(JSON.stringify(response), { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each(['LAX', 'SJU', 'YYZ'])('excludes Basic Economy with gl=us to %s and does not flag the check', async (destination) => {
    const { result, params } = await check({ destination });
    expect(params.get('exclude_basic')).toBe('true');
    expect(params.get('gl')).toBe('us');
    expect(result).toMatchObject({ status: 'Success', price: 250 });
    expect(result.degradedFilters).toBeUndefined();
  });

  it('flags international Standard Economy instead of sending the exclusion', async () => {
    const { result, params } = await check({ destination: 'LHR' });
    expect(params.has('exclude_basic')).toBe(false);
    expect(params.has('gl')).toBe(false);
    expect(result.degradedFilters).toEqual(['exclude_basic_economy']);
  });

  it('does not exclude or flag Basic Economy for other fares and cabins', async () => {
    for (const overrides of [{ fareTier: 'Basic Economy' }, { cabinClass: 'business' }] as Partial<Flight>[]) {
      mockFetch.mockClear();
      const { result, params } = await check({ destination: 'LHR', ...overrides });
      expect(params.has('exclude_basic')).toBe(false);
      expect(result.degradedFilters).toBeUndefined();
    }
  });

  it('shows the checked-bag warning only when bags were requested', async () => {
    const { result } = await check({ checkedBags: 1 });
    expect(result.degradedFilters).toEqual(['checked_bags']);
  });

  it('sends the maximum layover as a range, and omits it when there is no limit', async () => {
    expect((await check({ maxLayoverMinutes: 120 })).params.get('layover_duration')).toBe('0,120');
    mockFetch.mockClear();
    expect((await check()).params.has('layover_duration')).toBe(false);
  });
});
