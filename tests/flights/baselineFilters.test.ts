import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetHistory = vi.fn();

vi.mock('@/db/history', () => ({
  historyDb: { getByFlightId: (...args: unknown[]) => mockGetHistory(...args) },
}));

import { resolveBaselineDegradedFilters } from '@/services/flights/baselineFilters';

const flight = {
  id: 7,
  baselinePrice: 300,
  origin: 'DCA',
  destination: 'LAX',
  cabinClass: 'economy' as const,
  fareTier: 'Standard' as const,
};

// History is returned newest first, matching historyDb.getByFlightId
describe('resolveBaselineDegradedFilters', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses the earliest successful check at the starting price', () => {
    mockGetHistory.mockReturnValue([
      { status: 'Success', price: 300, degradedFilters: '["carry_on_bags"]' },
      { status: 'Success', price: 300, degradedFilters: '["checked_bags"]' },
      { status: 'Error', price: 300, degradedFilters: '["exclude_basic_economy"]' },
    ]);
    expect(resolveBaselineDegradedFilters(flight)).toEqual(['checked_bags']);
  });

  it('falls back to a check that stored a flight at the starting price', () => {
    mockGetHistory.mockReturnValue([
      {
        status: 'Success',
        price: 250,
        metadata: JSON.stringify([{ airline: 'DL', price: 250 }, { airline: 'UA', price: 300 }]),
        degradedFilters: '["exclude_basic_economy"]',
      },
    ]);
    expect(resolveBaselineDegradedFilters(flight)).toEqual(['exclude_basic_economy']);
  });

  it('treats older SearchApi prices with checked bags as unfiltered on international routes', () => {
    const withBag = { ...flight, destination: 'LHR', checkedBags: 1 };
    const record = { status: 'Success', price: 300, sourceUsed: 'searchapi', standardFareEstimated: 0 };
    mockGetHistory.mockReturnValue([record]);
    expect(resolveBaselineDegradedFilters(withBag)).toEqual(['exclude_basic_economy']);
    expect(resolveBaselineDegradedFilters({ ...withBag, destination: 'YYZ' })).toEqual([]);

    mockGetHistory.mockReturnValue([{ ...record, standardFareEstimated: 1 }]);
    expect(resolveBaselineDegradedFilters(withBag)).toEqual([]);
  });

  it('returns no filters when no check matches or there is no starting price', () => {
    mockGetHistory.mockReturnValue([
      { status: 'Success', price: 280, degradedFilters: '["checked_bags"]' },
    ]);
    expect(resolveBaselineDegradedFilters(flight)).toEqual([]);
    expect(resolveBaselineDegradedFilters({ ...flight, baselinePrice: 0 })).toEqual([]);
  });
});
