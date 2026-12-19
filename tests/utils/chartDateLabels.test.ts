import { describe, expect, it } from 'vitest';
import { selectDateLabelIndices } from '@/components/priceChart/chartDateLabels';

describe('selectDateLabelIndices', () => {
  it('returns nothing without checks and one label for a single check', () => {
    expect(selectDateLabelIndices([], []).size).toBe(0);
    expect(Array.from(selectDateLabelIndices(['Dec 1'], [55]))).toEqual([0]);
  });

  it('labels every new date when they fit', () => {
    const labels = ['Dec 1', 'Dec 1', 'Dec 2', 'Dec 3'];
    const picked = selectDateLabelIndices(labels, [55, 155, 255, 355]);
    expect(Array.from(picked).sort((a, b) => a - b)).toEqual([0, 2, 3]);
  });

  it('keeps the first and last labels and the minimum spacing with many checks', () => {
    const labels = Array.from({ length: 60 }, (_, i) => `Day ${i}`);
    const xCoords = labels.map((_, i) => 55 + (i * 650) / 59);
    const picked = Array.from(selectDateLabelIndices(labels, xCoords)).sort((a, b) => a - b);
    expect(picked[0]).toBe(0);
    expect(picked[picked.length - 1]).toBe(59);
    expect(picked.length).toBeGreaterThan(5);
    for (let i = 1; i < picked.length; i++) {
      expect(xCoords[picked[i]] - xCoords[picked[i - 1]]).toBeGreaterThanOrEqual(44);
    }
  });
});
