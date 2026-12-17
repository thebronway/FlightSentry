import { describe, it, expect } from 'vitest';
import type { TrackedFlightLeg } from '@/types';
import {
  deriveOperatingPnrFromLegs,
  getAdditionalDistinctLegPnrs,
} from '@/utils/flightLegs';

describe('deriveOperatingPnrFromLegs & getAdditionalDistinctLegPnrs', () => {
  it('derives the first non-primary partner PNR across outbound and return legs and suppresses duplicate Leg PNRs', () => {
    const singlePartnerLegs: TrackedFlightLeg[] = [
      { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK', pnr: 'FAPMKH' },
      { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR', pnr: 'FAPMKH' },
    ];

    expect(deriveOperatingPnrFromLegs(singlePartnerLegs, [], 'JLRVLK')).toBe('FAPMKH');
    // Same code as operatingPnr -> returns empty array so card does not repeat "Leg PNRs: AA FAPMKH"
    expect(
      getAdditionalDistinctLegPnrs(singlePartnerLegs, [], 'JLRVLK', 'FAPMKH')
    ).toEqual([]);
  });

  it('ignores leg PNRs matching primary booking PNR and surfaces additional distinct partner locators on 3-carrier itineraries', () => {
    const multiPartnerOut: TrackedFlightLeg[] = [
      { airline: 'AS', flightNumber: '310', origin: 'SEA', destination: 'JFK', pnr: 'AS7K9M' },
      { airline: 'AA', flightNumber: '452', origin: 'JFK', destination: 'BOS', pnr: 'AA4P2Q' },
    ];
    const multiPartnerRet: TrackedFlightLeg[] = [
      { airline: 'BA', flightNumber: '178', origin: 'BOS', destination: 'LHR', pnr: 'BA8888' },
      { airline: 'IB', flightNumber: '3165', origin: 'LHR', destination: 'MAD', pnr: 'IB9999' },
    ];

    const derived = deriveOperatingPnrFromLegs(multiPartnerOut, multiPartnerRet, 'AS7K9M');
    expect(derived).toBe('AA4P2Q');

    expect(
      getAdditionalDistinctLegPnrs(multiPartnerOut, multiPartnerRet, 'AS7K9M', derived)
    ).toEqual(['BA BA8888', 'IB IB9999']);
  });

  it('returns null when all connecting leg PNRs are empty or match primary PNR', () => {
    const noPartnerLegs: TrackedFlightLeg[] = [
      { airline: 'DL', flightNumber: '100', origin: 'DCA', destination: 'ATL', pnr: null },
      { airline: 'DL', flightNumber: '200', origin: 'ATL', destination: 'LAX', pnr: 'DL1234' },
    ];

    expect(deriveOperatingPnrFromLegs(noPartnerLegs, [], 'DL1234')).toBeNull();
    expect(deriveOperatingPnrFromLegs([], [], 'DL1234')).toBeNull();
  });
});