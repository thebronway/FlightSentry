import { describe, it, expect } from 'vitest';
import { normalizeBookingAmounts, rescaleAmountInput, resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';

describe('purchaseMath: normalizeBookingAmounts & resolveFlightPurchaseBreakdown', () => {
  it('computes net base airfare from single-passenger totalPaid minus nonFareExtras', () => {
    const res = normalizeBookingAmounts({
      isPoints: false,
      passengers: 1,
      inputScale: 'per_person',
      totalPaid: 410,
      nonFareExtras: 60,
    });

    expect(res).toEqual({
      passengers: 1,
      perPersonBaseFare: 350,
      perPersonExtras: 60,
      perPersonTotalPaid: 410,
      groupBaseFare: 350,
      groupExtras: 60,
      groupTotalPaid: 410,
    });
  });

  it('normalizes multi-passenger group_total receipt and extras into per-person benchmark amounts', () => {
    const res = normalizeBookingAmounts({
      isPoints: false,
      passengers: 2,
      inputScale: 'group_total',
      totalPaid: 820,
      nonFareExtras: 120,
    });

    expect(res).toEqual({
      passengers: 2,
      perPersonBaseFare: 350,
      perPersonExtras: 60,
      perPersonTotalPaid: 410,
      groupBaseFare: 700,
      groupExtras: 120,
      groupTotalPaid: 820,
    });
  });

  it('ignores nonFareExtras on Points/Miles bookings and returns null perPersonExtras', () => {
    const res = normalizeBookingAmounts({
      isPoints: true,
      passengers: 2,
      inputScale: 'per_person',
      totalPaid: 25000,
      nonFareExtras: 80,
    });

    expect(res.perPersonBaseFare).toBe(25000);
    expect(res.perPersonExtras).toBeNull();
    expect(res.groupExtras).toBe(0);
  });

  it('supports legacy netBasePrice callers without totalPaid while recording optional extras', () => {
    const withoutExtras = normalizeBookingAmounts({
      isPoints: false,
      passengers: 1,
      netBasePrice: 295,
    });
    expect(withoutExtras.perPersonBaseFare).toBe(295);
    expect(withoutExtras.perPersonExtras).toBeNull();
    expect(withoutExtras.perPersonTotalPaid).toBe(295);

    const withExtras = normalizeBookingAmounts({
      isPoints: false,
      passengers: 2,
      netBasePrice: 295,
      nonFareExtras: 45,
    });
    expect(withExtras.perPersonBaseFare).toBe(295);
    expect(withExtras.perPersonExtras).toBe(45);
    expect(withExtras.perPersonTotalPaid).toBe(340);
    expect(withExtras.groupTotalPaid).toBe(680);
  });

  it('rejects negative extras, non-positive totalPaid, and extras >= totalPaid', () => {
    expect(() =>
      normalizeBookingAmounts({
        isPoints: false,
        totalPaid: 300,
        nonFareExtras: -10,
      })
    ).toThrow(/zero or a positive amount/i);

    expect(() =>
      normalizeBookingAmounts({
        isPoints: false,
        totalPaid: 0,
      })
    ).toThrow(/greater than zero/i);

    expect(() =>
      normalizeBookingAmounts({
        isPoints: false,
        totalPaid: 300,
        nonFareExtras: 300,
      })
    ).toThrow(/less than the total amount paid/i);

    expect(() =>
      normalizeBookingAmounts({
        isPoints: false,
        totalPaid: 300,
        nonFareExtras: 350,
      })
    ).toThrow(/less than the total amount paid/i);
  });

  it('reconstructs per-person and group totals cleanly in resolveFlightPurchaseBreakdown', () => {
    const bookedWithExtras = resolveFlightPurchaseBreakdown({
      purchasePrice: 310,
      nonFareExtrasAmount: 55,
      passengers: 3,
    });

    expect(bookedWithExtras).toEqual({
      hasPurchasePrice: true,
      hasExtras: true,
      passengers: 3,
      perPersonBaseFare: 310,
      perPersonExtras: 55,
      perPersonTotalPaid: 365,
      groupBaseFare: 930,
      groupExtras: 165,
      groupTotalPaid: 1095,
    });

    const unbooked = resolveFlightPurchaseBreakdown({
      purchasePrice: null,
      nonFareExtrasAmount: null,
      passengers: 1,
    });
    expect(unbooked.hasPurchasePrice).toBe(false);
    expect(unbooked.hasExtras).toBe(false);
    expect(unbooked.perPersonTotalPaid).toBe(0);
  });
});

describe('rescaleAmountInput', () => {
  it('converts between per-person and group amounts', () => {
    expect(rescaleAmountInput('412.35', 2, 'per_person', 'group_total')).toBe('824.7');
    expect(rescaleAmountInput('824.70', 2, 'group_total', 'per_person')).toBe('412.35');
  });

  it('leaves the text alone when nothing needs converting', () => {
    expect(rescaleAmountInput('412.30', 2, 'per_person', 'per_person')).toBe('412.30');
    expect(rescaleAmountInput('', 2, 'per_person', 'group_total')).toBe('');
    expect(rescaleAmountInput('300', 1, 'per_person', 'group_total')).toBe('300');
  });
});
