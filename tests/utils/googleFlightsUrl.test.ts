import { describe, it, expect } from 'vitest';
import { buildGoogleFlightsUrl } from '@/utils/googleFlightsUrl';

describe('buildGoogleFlightsUrl', () => {
  it('encodes Standard Economy with exclude-basic tfu token and currency', () => {
    const rawUrl = buildGoogleFlightsUrl({
      origin: 'JFK',
      destination: 'LAX',
      departureDate: '2026-12-20',
      cabinClass: 'economy',
      fareTier: 'Standard',
      currency: 'USD',
    });

    const parsed = new URL(rawUrl);
    expect(parsed.origin + parsed.pathname).toBe('https://www.google.com/travel/flights/search');
    expect(parsed.searchParams.get('tfs')).toBeTruthy();
    expect(parsed.searchParams.get('tfu')).toBe('EgYIABAAGAA');
    expect(parsed.searchParams.get('curr')).toBe('USD');
    expect(parsed.searchParams.get('hl')).toBe('en');

    const decoded = Buffer.from(parsed.searchParams.get('tfs')!, 'base64url').toString('utf8');
    expect(decoded).toContain('2026-12-20');
    expect(decoded).toContain('JFK');
    expect(decoded).toContain('LAX');
  });

  it('omits tfu token for Basic Economy and non-economy cabins', () => {
    const basicUrl = new URL(
      buildGoogleFlightsUrl({
        origin: 'DCA',
        destination: 'ORD',
        departureDate: '2026-11-15',
        cabinClass: 'economy',
        fareTier: 'Basic Economy',
      })
    );
    expect(basicUrl.searchParams.get('tfu')).toBeNull();

    const bizUrl = new URL(
      buildGoogleFlightsUrl({
        origin: 'DCA',
        destination: 'ORD',
        departureDate: '2026-11-15',
        cabinClass: 'business',
        fareTier: 'Standard',
      })
    );
    expect(bizUrl.searchParams.get('tfu')).toBeNull();
  });

  it('expands metro codes and falls back to fiat currency for points', () => {
    const url = new URL(
      buildGoogleFlightsUrl(
        {
          origin: 'WAS',
          destination: 'DFW, DAL',
          departureDate: '2026-12-01',
          currency: 'AAdvantage miles',
        },
        { fallbackCurrency: 'EUR' }
      )
    );

    expect(url.searchParams.get('curr')).toBe('EUR');
    const decoded = Buffer.from(url.searchParams.get('tfs')!, 'base64url').toString('utf8');
    expect(decoded).toContain('DCA');
    expect(decoded).toContain('IAD');
    expect(decoded).toContain('BWI');
    expect(decoded).toContain('DFW');
    expect(decoded).toContain('DAL');
  });

  it('encodes repeated adult passenger entries in tfs protobuf when passengers > 1', () => {
    const oneAdultUrl = new URL(
      buildGoogleFlightsUrl({
        origin: 'JFK',
        destination: 'LAX',
        departureDate: '2026-12-20',
        passengers: 1,
      })
    );
    const threeAdultsUrl = new URL(
      buildGoogleFlightsUrl({
        origin: 'JFK',
        destination: 'LAX',
        departureDate: '2026-12-20',
        passengers: 3,
      })
    );

    const bytes1 = Buffer.from(oneAdultUrl.searchParams.get('tfs')!, 'base64url');
    const bytes3 = Buffer.from(threeAdultsUrl.searchParams.get('tfs')!, 'base64url');
    // Each additional adult adds 2 protobuf bytes (tag 0x40, value 0x01)
    expect(bytes3.length - bytes1.length).toBe(4);
  });

  it('encodes round-trip URLs with both outbound and return Protobuf slices', () => {
    const rtUrl = new URL(
      buildGoogleFlightsUrl({
        tripType: 'round_trip',
        origin: 'JFK',
        destination: 'LHR',
        departureDate: '2026-12-20',
        returnDate: '2026-12-28',
        cabinClass: 'economy',
        fareTier: 'Standard',
        currency: 'USD',
      })
    );

    const decoded = Buffer.from(rtUrl.searchParams.get('tfs')!, 'base64url').toString('utf8');
    expect(decoded).toContain('2026-12-20');
    expect(decoded).toContain('2026-12-28');
    expect(decoded).toContain('JFK');
    expect(decoded).toContain('LHR');
  });

  it('returns base Google Flights URL when required fields are missing', () => {
    expect(
      buildGoogleFlightsUrl({ origin: '', destination: 'LAX', departureDate: '2026-12-20' })
    ).toBe('https://www.google.com/travel/flights');
  });
});