import { describe, it, expect } from 'vitest';
import { buildKayakFlightsUrl, getKayakFlightsUrl } from '@/utils/kayakUrl';

describe('buildKayakFlightsUrl & getKayakFlightsUrl', () => {
  it('builds one-way KAYAK URLs omitting curr=USD and fs when defaults are used', () => {
    const url = new URL(
      buildKayakFlightsUrl({
        origin: 'DCA',
        destination: 'LAX',
        departureDate: '2027-06-01',
        cabinClass: 'economy',
        currency: 'USD',
      })
    );

    expect(url.origin).toBe('https://www.kayak.com');
    expect(url.pathname).toBe('/flights/DCA-LAX/2027-06-01/economy/1adults');
    expect(url.searchParams.get('sort')).toBe('price_a');
    expect(url.searchParams.get('fs')).toBeNull();
    expect(url.searchParams.get('curr')).toBeNull();
  });

  it('expands metro codes and regional clusters, encodes cabin, passengers, bags, stops, and non-USD currency', () => {
    const url = new URL(
      buildKayakFlightsUrl({
        origin: 'WAS',
        destination: 'DFW, DAL',
        departureDate: '2027-06-01',
        cabinClass: 'premium_economy',
        passengers: 3,
        carryOnBags: 1,
        checkedBags: 2,
        maxStops: 1,
        currency: 'GBP',
      })
    );

    expect(url.pathname).toBe('/flights/DCA,IAD,BWI-DFW,DAL/2027-06-01/premium/3adults');
    expect(url.searchParams.get('sort')).toBe('price_a');
    expect(url.searchParams.get('fs')).toBe('cfc=1;bfc=2;stops=~0,1');
    expect(url.searchParams.get('curr')).toBe('GBP');
  });

  it('encodes round-trip paths, nonstop stops=~0, 2-stop stops=~0,1,2, and points currency fallback', () => {
    const rtUrl = new URL(
      getKayakFlightsUrl(
        {
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2027-04-10',
          returnDate: '2027-04-17',
          cabinClass: 'business',
          passengers: 2,
          carryOnBags: 1,
          maxStops: 0,
          currency: 'AAdvantage miles',
        },
        'EUR'
      )
    );

    expect(rtUrl.pathname).toBe('/flights/JFK-LHR/2027-04-10/2027-04-17/business/2adults');
    expect(rtUrl.searchParams.get('fs')).toBe('cfc=1;stops=~0');
    expect(rtUrl.searchParams.get('curr')).toBe('EUR');

    const twoStopUrl = new URL(
      buildKayakFlightsUrl({
        origin: 'JFK',
        destination: 'NRT',
        departureDate: '2027-05-01',
        cabinClass: 'first',
        maxStops: 2,
      })
    );
    expect(twoStopUrl.pathname).toBe('/flights/JFK-NRT/2027-05-01/first/1adults');
    expect(twoStopUrl.searchParams.get('fs')).toBe('stops=~0,1,2');
  });

  it('returns base KAYAK flights URL when required route or date fields are missing', () => {
    expect(
      buildKayakFlightsUrl({
        origin: '',
        destination: 'LAX',
        departureDate: '2027-06-01',
      })
    ).toBe('https://www.kayak.com/flights');
  });
});