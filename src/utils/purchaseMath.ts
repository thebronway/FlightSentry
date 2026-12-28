import { Flight } from '@/types';

export type PurchaseInputScale = 'per_person' | 'group_total';

export interface NormalizeBookingAmountsInput {
  isPoints: boolean;
  passengers?: number | null;
  inputScale?: PurchaseInputScale;
  /**
   * Gross amount paid (total receipt including extras) in `inputScale` units,
   * OR `netBasePrice` if `totalPaid` is omitted (backwards-compatible API callers).
   */
  totalPaid?: number | null;
  /**
   * Backwards-compatible net base airfare per person when `totalPaid` is not supplied.
   */
  netBasePrice?: number | null;
  /**
   * Optional non-fare extras included in `totalPaid`, in `inputScale` units.
   */
  nonFareExtras?: number | null;
}

export interface NormalizedBookingAmounts {
  passengers: number;
  /** Per-person net base airfare benchmark stored in `flights.purchasePrice` */
  perPersonBaseFare: number;
  /** Per-person non-fare extras stored in `flights.nonFareExtrasAmount` (null if 0 or points) */
  perPersonExtras: number | null;
  /** Per-person gross receipt paid (`perPersonBaseFare + (perPersonExtras ?? 0)`) */
  perPersonTotalPaid: number;
  /** Group total net base airfare (`perPersonBaseFare * passengers`) */
  groupBaseFare: number;
  /** Group total non-fare extras (`(perPersonExtras ?? 0) * passengers`) */
  groupExtras: number;
  /** Group total gross receipt paid (`perPersonTotalPaid * passengers`) */
  groupTotalPaid: number;
}

export interface FlightPurchaseBreakdown {
  hasPurchasePrice: boolean;
  hasExtras: boolean;
  passengers: number;
  perPersonBaseFare: number;
  perPersonExtras: number;
  perPersonTotalPaid: number;
  groupBaseFare: number;
  groupExtras: number;
  groupTotalPaid: number;
}

export function clampPassengerCount(passengers?: number | null): number {
  if (typeof passengers === 'number' && Number.isFinite(passengers)) {
    return Math.min(9, Math.max(1, Math.trunc(passengers)));
  }
  return 1;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Converts a typed amount between per-person and group units; blank or invalid input is returned unchanged. */
export function rescaleAmountInput(
  raw: string,
  passengers: number | null | undefined,
  from: PurchaseInputScale,
  to: PurchaseInputScale
): string {
  const amount = parseFloat(raw);
  if (from === to || !Number.isFinite(amount)) return raw;
  const pax = clampPassengerCount(passengers);
  return String(roundMoney(to === 'group_total' ? amount * pax : amount / pax));
}

/**
 * Validates and normalizes gross receipt paid and optional non-fare extras into
 * per-person stored benchmark amounts (`perPersonBaseFare` and `perPersonExtras`).
 *
 * Supports two calling conventions:
 * 1. Receipt convention (`totalPaid` provided): `base = totalPaid - extras` (scaled by `passengers` when `inputScale === 'group_total'`).
 * 2. Legacy/API convention (`netBasePrice` provided without `totalPaid`): `perPersonBaseFare` is already net base airfare per person, and any `nonFareExtras` is per-person extras recorded alongside it (or deducted when `totalPaid` is explicitly passed).
 *
 * Throws an `Error` with a clear human-readable message if amounts are invalid
 * (e.g., `extras < 0`, `totalPaid <= 0`, or `extras >= totalPaid`).
 */
export function normalizeBookingAmounts(
  input: NormalizeBookingAmountsInput
): NormalizedBookingAmounts {
  const passengers = clampPassengerCount(input.passengers);
  const scale: PurchaseInputScale = input.inputScale || 'per_person';
  const divisor = scale === 'group_total' ? passengers : 1;

  const rawExtras =
    !input.isPoints &&
    input.nonFareExtras !== undefined &&
    input.nonFareExtras !== null
      ? Number(input.nonFareExtras)
      : 0;

  if (!Number.isFinite(rawExtras) || rawExtras < 0) {
    throw new Error('Non-fare extras must be zero or a positive amount.');
  }

  if (input.totalPaid !== undefined && input.totalPaid !== null) {
    const gross = Number(input.totalPaid);
    if (!Number.isFinite(gross) || gross <= 0) {
      throw new Error(
        input.isPoints
          ? 'Points redeemed must be greater than zero.'
          : 'Total amount paid must be greater than zero.'
      );
    }

    if (!input.isPoints && rawExtras > 0 && rawExtras >= gross) {
      throw new Error(
        'Non-fare extras must be less than the total amount paid so the tracked base airfare remains greater than zero.'
      );
    }

    const netScaled = input.isPoints ? gross : gross - rawExtras;
    const perPersonBaseFare = input.isPoints
      ? Math.round(netScaled / divisor)
      : roundMoney(netScaled / divisor);

    if (perPersonBaseFare <= 0) {
      throw new Error('Tracked base airfare benchmark must be greater than zero.');
    }

    const perPersonExtras =
      !input.isPoints && rawExtras > 0 ? roundMoney(rawExtras / divisor) : null;
    const effectiveExtras = perPersonExtras ?? 0;
    const perPersonTotalPaid = input.isPoints
      ? perPersonBaseFare
      : roundMoney(perPersonBaseFare + effectiveExtras);

    return {
      passengers,
      perPersonBaseFare,
      perPersonExtras,
      perPersonTotalPaid,
      groupBaseFare: input.isPoints
        ? perPersonBaseFare * passengers
        : roundMoney(perPersonBaseFare * passengers),
      groupExtras: input.isPoints ? 0 : roundMoney(effectiveExtras * passengers),
      groupTotalPaid: input.isPoints
        ? perPersonTotalPaid * passengers
        : roundMoney(perPersonTotalPaid * passengers),
    };
  }

  // Fallback convention: netBasePrice is already per-person net base airfare
  const netBase =
    input.netBasePrice !== undefined && input.netBasePrice !== null
      ? Number(input.netBasePrice)
      : NaN;

  if (!Number.isFinite(netBase) || netBase <= 0) {
    throw new Error(
      input.isPoints
        ? 'Points redeemed must be greater than zero.'
        : 'Purchase price must be greater than zero.'
    );
  }

  const perPersonBaseFare = input.isPoints ? Math.round(netBase) : roundMoney(netBase);
  const perPersonExtras =
    !input.isPoints && rawExtras > 0 ? roundMoney(rawExtras / divisor) : null;
  const effectiveExtras = perPersonExtras ?? 0;
  const perPersonTotalPaid = input.isPoints
    ? perPersonBaseFare
    : roundMoney(perPersonBaseFare + effectiveExtras);

  return {
    passengers,
    perPersonBaseFare,
    perPersonExtras,
    perPersonTotalPaid,
    groupBaseFare: input.isPoints
      ? perPersonBaseFare * passengers
      : roundMoney(perPersonBaseFare * passengers),
    groupExtras: input.isPoints ? 0 : roundMoney(effectiveExtras * passengers),
    groupTotalPaid: input.isPoints
      ? perPersonTotalPaid * passengers
      : roundMoney(perPersonTotalPaid * passengers),
  };
}

/**
 * Derives per-person and group base-fare, extras, and total-paid display figures
 * from a persisted `Flight` row.
 */
export function resolveFlightPurchaseBreakdown(
  flight: Pick<Flight, 'purchasePrice' | 'nonFareExtrasAmount' | 'passengers'>
): FlightPurchaseBreakdown {
  const passengers = clampPassengerCount(flight.passengers);
  const hasPurchasePrice =
    typeof flight.purchasePrice === 'number' &&
    Number.isFinite(flight.purchasePrice) &&
    flight.purchasePrice > 0;

  const perPersonBaseFare = hasPurchasePrice ? roundMoney(flight.purchasePrice!) : 0;
  const hasExtras =
    hasPurchasePrice &&
    typeof flight.nonFareExtrasAmount === 'number' &&
    Number.isFinite(flight.nonFareExtrasAmount) &&
    flight.nonFareExtrasAmount > 0;

  const perPersonExtras = hasExtras ? roundMoney(flight.nonFareExtrasAmount!) : 0;
  const perPersonTotalPaid = roundMoney(perPersonBaseFare + perPersonExtras);

  return {
    hasPurchasePrice,
    hasExtras,
    passengers,
    perPersonBaseFare,
    perPersonExtras,
    perPersonTotalPaid,
    groupBaseFare: roundMoney(perPersonBaseFare * passengers),
    groupExtras: roundMoney(perPersonExtras * passengers),
    groupTotalPaid: roundMoney(perPersonTotalPaid * passengers),
  };
}