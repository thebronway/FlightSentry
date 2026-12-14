import { describe, it, expect } from 'vitest';
import { isUsOrCanadaRoute, resolveEffectiveBaggageForQuery } from '@/utils/standardFareEstimation';

describe('standardFareEstimation: US/CA detection & +1 checked bag proxy', () => {
  it('identifies US, US-territory, and Canadian routes (including metro codes) vs international routes', () => {
    expect(isUsOrCanadaRoute('WAS', 'LAX')).toBe(true);
    expect(isUsOrCanadaRoute('JFK', 'YYZ')).toBe(true);
    expect(isUsOrCanadaRoute('MIA', 'SJU')).toBe(true);
    expect(isUsOrCanadaRoute('JFK', 'LHR')).toBe(false);
    expect(isUsOrCanadaRoute('CDG', 'FCO')).toBe(false);
    expect(isUsOrCanadaRoute('LON', 'NYC')).toBe(false);
  });

  it('activates +1 checked bag proxy for international Standard Economy when checkedBags === 0', () => {
    const intl = resolveEffectiveBaggageForQuery({
      origin: 'JFK',
      destination: 'LHR',
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 2,
      carryOnBags: 1,
      checkedBags: 0,
      estimateStandardWithBag: 1,
    });

    expect(intl).toEqual({
      passengers: 2,
      carryOnBags: 1,
      explicitCheckedBags: 0,
      effectiveCheckedBags: 1,
      standardFareEstimated: true,
      isInternationalRoute: true,
    });
  });

  it('supersedes estimation and avoids double-counting when user explicitly selects 1 or 2 checked bags', () => {
    const withExplicitBag = resolveEffectiveBaggageForQuery({
      origin: 'JFK',
      destination: 'LHR',
      cabinClass: 'economy',
      fareTier: 'Standard',
      checkedBags: 1,
      estimateStandardWithBag: 1,
    });
    expect(withExplicitBag.effectiveCheckedBags).toBe(1);
    expect(withExplicitBag.standardFareEstimated).toBe(false);

    const withTwoBags = resolveEffectiveBaggageForQuery({
      origin: 'JFK',
      destination: 'LHR',
      cabinClass: 'economy',
      fareTier: 'Standard',
      checkedBags: 2,
      estimateStandardWithBag: 1,
    });
    expect(withTwoBags.effectiveCheckedBags).toBe(2);
    expect(withTwoBags.standardFareEstimated).toBe(false);
  });

  it('does not activate proxy on US/CA routes unless native Basic exclusion is forced unavailable (e.g. KAYAK)', () => {
    const domestic = resolveEffectiveBaggageForQuery({
      origin: 'DCA',
      destination: 'LAX',
      cabinClass: 'economy',
      fareTier: 'Standard',
      checkedBags: 0,
      estimateStandardWithBag: 1,
    });
    expect(domestic.effectiveCheckedBags).toBe(0);
    expect(domestic.standardFareEstimated).toBe(false);

    const domesticKayak = resolveEffectiveBaggageForQuery(
      {
        origin: 'DCA',
        destination: 'LAX',
        cabinClass: 'economy',
        fareTier: 'Standard',
        checkedBags: 0,
        estimateStandardWithBag: 1,
      },
      { forceNativeBasicUnavailable: true }
    );
    expect(domesticKayak.effectiveCheckedBags).toBe(1);
    expect(domesticKayak.standardFareEstimated).toBe(true);
  });

  it('respects estimateStandardWithBag = 0 and skips proxy for Basic Economy or Business cabins', () => {
    expect(
      resolveEffectiveBaggageForQuery({
        origin: 'JFK',
        destination: 'LHR',
        cabinClass: 'economy',
        fareTier: 'Standard',
        checkedBags: 0,
        estimateStandardWithBag: 0,
      }).standardFareEstimated
    ).toBe(false);

    expect(
      resolveEffectiveBaggageForQuery({
        origin: 'JFK',
        destination: 'LHR',
        cabinClass: 'economy',
        fareTier: 'Basic Economy',
        checkedBags: 0,
        estimateStandardWithBag: 1,
      }).standardFareEstimated
    ).toBe(false);

    expect(
      resolveEffectiveBaggageForQuery({
        origin: 'JFK',
        destination: 'LHR',
        cabinClass: 'business',
        fareTier: 'Standard',
        checkedBags: 0,
        estimateStandardWithBag: 1,
      }).standardFareEstimated
    ).toBe(false);
  });
});