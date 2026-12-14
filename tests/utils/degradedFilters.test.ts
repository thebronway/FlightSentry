import { describe, it, expect } from 'vitest';
import { formatDegradedFiltersSummary, normalizeDegradedFilters, serializeDegradedFilters, synthesizeMeteredDegradedFilters } from '@/utils/degradedFilters';

describe('degradedFilters utilities', () => {
  it('normalizes, deduplicates, and serializes valid degraded filter flags', () => {
    expect(
      normalizeDegradedFilters(['exclude_basic_economy', 'unknown_flag', 'exclude_basic_economy', 'checked_bags'])
    ).toEqual(['exclude_basic_economy', 'checked_bags']);

    expect(normalizeDegradedFilters('["carry_on_bags"]')).toEqual(['carry_on_bags']);
    expect(normalizeDegradedFilters('not-json')).toEqual([]);

    expect(serializeDegradedFilters([])).toBeNull();
    expect(serializeDegradedFilters(['exclude_basic_economy'])).toBe('["exclude_basic_economy"]');
    expect(formatDegradedFiltersSummary(['exclude_basic_economy', 'checked_bags'])).toBe(
      'Basic Economy not excluded · Checked bag filter unavailable'
    );
  });

  it('synthesizes checked_bags degradation for SerpAPI when checked bags are requested', () => {
    expect(
      synthesizeMeteredDegradedFilters('serpapi', { checkedBags: 1, fareTier: 'Standard' })
    ).toEqual(['checked_bags']);
    expect(
      synthesizeMeteredDegradedFilters('serpapi', { checkedBags: 0, fareTier: 'Standard' })
    ).toEqual([]);
    expect(
      synthesizeMeteredDegradedFilters('searchapi', { checkedBags: 1, fareTier: 'Standard' })
    ).toEqual([]);
    expect(
      synthesizeMeteredDegradedFilters('searchapi', { checkedBags: 2, fareTier: 'Standard' })
    ).toEqual(['checked_bags']);
  });
});