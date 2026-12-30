import { describe, expect, it } from 'vitest';
import { buildGoogleFlightsUrl } from '@/utils/googleFlightsUrl';
import { buildKayakFlightsUrl } from '@/utils/kayakUrl';
import { isLimitedListMiss } from '@/utils/searchWarnings';
import { applyReturnFlightAirports, formatTripRoute, getReturnAirportIssue, isInSameAirportArea, keepValidReturnAirports, normalizeReturnAirports } from '@/utils/returnAirports';
import { flightSchema } from '@/utils/validation';

const trip = { tripType: 'round_trip' as const, origin: 'LHR', destination: 'FLR' };

describe('return airports', () => {
  it('knows which airports share an area', () => {
    expect(isInSameAirportArea('LHR', 'LCY')).toBe(true);
    expect(isInSameAirportArea('LON', 'LCY, LGW')).toBe(true);
    expect(isInSameAirportArea('SFO', 'OAK')).toBe(true);
    expect(isInSameAirportArea('LHR', 'LCY, MAN')).toBe(false);
    expect(isInSameAirportArea('FLR', 'PSA')).toBe(false);
    expect(isInSameAirportArea('FLR', null)).toBe(false);
  });

  it('stores only airports that differ from the reversed outbound flight', () => {
    expect(normalizeReturnAirports({ ...trip, returnOrigin: 'flr', returnDestination: ' lcy ' })).toEqual({ returnOrigin: null, returnDestination: 'LCY' });
    expect(normalizeReturnAirports({ ...trip, tripType: 'one_way', returnDestination: 'LCY' })).toEqual({ returnOrigin: null, returnDestination: null });
    expect(normalizeReturnAirports({ ...trip, origin: 'DFW, DAL', returnDestination: 'DAL,DFW' }).returnDestination).toBeNull();
    expect(keepValidReturnAirports({ ...trip, origin: 'JFK', returnDestination: 'LCY' }).returnDestination).toBeNull();
  });

  it('explains airports that cannot be used', () => {
    expect(getReturnAirportIssue({ ...trip, returnDestination: 'LCY' })).toBeNull();
    expect(getReturnAirportIssue({ ...trip, returnOrigin: 'PSA' })).toEqual({ field: 'returnOrigin', message: 'Return From (PSA) must be in the same area as FLR' });
    expect(getReturnAirportIssue({ ...trip, returnDestination: 'LON' }, { singleAirportOnly: true })?.field).toBe('returnDestination');
  });

  it('uses the airports of a known return flight unless the search covers them', () => {
    expect(applyReturnFlightAirports(trip, { origin: 'FLR', destination: 'LGW' }).returnDestination).toBe('LGW');
    expect(applyReturnFlightAirports({ ...trip, origin: 'LON' }, { destination: 'LGW' }).returnDestination).toBeNull();
    expect(applyReturnFlightAirports({ ...trip, returnDestination: 'LCY, LGW' }, { destination: 'LGW' }).returnDestination).toBe('LCY, LGW');
  });

  it('formats routes', () => {
    expect(formatTripRoute(trip)).toBe('LHR ⇄ FLR');
    expect(formatTripRoute({ ...trip, returnDestination: 'LCY' })).toBe('LHR → FLR / FLR → LCY');
    expect(formatTripRoute({ ...trip, tripType: 'one_way' })).toBe('LHR → FLR');
  });

  it('builds multi-city links only when the return differs', () => {
    const search = { ...trip, departureDate: '2027-02-27', returnDate: '2027-03-02' };
    expect(buildKayakFlightsUrl({ ...search, returnDestination: 'LCY' })).toContain('/flights/LHR-FLR/2027-02-27/FLR-LCY/2027-03-02/');
    expect(buildKayakFlightsUrl({ ...search, returnDestination: 'LHR' })).toBe(buildKayakFlightsUrl(search));
    expect(buildGoogleFlightsUrl({ ...search, returnDestination: 'LHR' })).toBe(buildGoogleFlightsUrl(search));
    const tfs = new URL(buildGoogleFlightsUrl({ ...search, returnDestination: 'LCY' })).searchParams.get('tfs')!;
    const bytes = Buffer.from(tfs, 'base64url');
    expect([bytes[2], bytes[3]]).toEqual([0x10, 3]); // Trip type 3 = multi-city
    expect(bytes.toString('latin1')).toContain('LCY');
  });

  it('links to a KAYAK round trip covering both flights when a bag is included', () => {
    const search = { ...trip, departureDate: '2027-02-27', returnDate: '2027-03-02', returnDestination: 'LCY' };
    expect(buildKayakFlightsUrl({ ...search, checkedBags: 1 })).toContain('/flights/LHR,LCY-FLR/2027-02-27/2027-03-02/');
    expect(buildKayakFlightsUrl({ ...search, carryOnBags: 1 })).toContain('/flights/LHR,LCY-FLR/2027-02-27/2027-03-02/');
    const manyAirports = ['LHR', 'LGW', 'STN', 'LTN', 'SEN', 'SOU', 'BRS', 'BHX'];
    expect(buildKayakFlightsUrl({ ...search, origin: manyAirports, checkedBags: 1 })).toContain('/FLR-LCY/2027-03-02/');
  });

  it('does not treat an empty limited list as sold out', () => {
    expect(isLimitedListMiss('SoldOut', '["matching_trips_may_be_missing"]')).toBe(true);
    expect(isLimitedListMiss('SoldOut', '["airline_prices_may_be_missing"]')).toBe(false);
    expect(isLimitedListMiss('Success', '["matching_trips_may_be_missing"]')).toBe(false);
  });

  it('validates flights sent to the API', () => {
    const base = { searchMode: 'Route', ...trip, departureDate: '2027-02-27', returnDate: '2027-03-02' };
    expect(flightSchema.safeParse({ ...base, returnDestination: 'LCY' }).success).toBe(true);
    const rejected = flightSchema.safeParse({ ...base, returnDestination: 'MAN' });
    expect(rejected.success).toBe(false);
    expect(rejected.error?.issues[0].path).toEqual(['returnDestination']);
  });
});
