import { Settings } from '@/types';
import { isPointsCurrency } from '@/utils/format';
import { parsePointsCurrencies } from '@/utils/flightHelpers';
import { normalizeBookingAmounts, NormalizedBookingAmounts, PurchaseInputScale } from '@/utils/purchaseMath';
import { FlightServiceError } from './errors';

export { parsePointsCurrencies };

export function resolveServiceBookingAmounts(params: {
  isPoints: boolean;
  passengers?: number | null;
  inputScale?: PurchaseInputScale;
  totalPaid?: number | null;
  purchasePrice?: number | null;
  nonFareExtrasAmount?: number | null;
}): NormalizedBookingAmounts {
  try {
    return normalizeBookingAmounts({
      isPoints: params.isPoints,
      passengers: params.passengers,
      inputScale: params.inputScale,
      totalPaid: params.totalPaid,
      netBasePrice: params.purchasePrice,
      nonFareExtras: params.nonFareExtrasAmount,
    });
  } catch (err: any) {
    throw new FlightServiceError(
      400,
      'bad_request',
      err?.message || 'Invalid booking purchase or extras amount.'
    );
  }
}

export function isFlightPointsCurrency(currency: string | null | undefined, settings: Settings): boolean {
  if (!currency) return false;
  const pointsList = parsePointsCurrencies(settings.pointsCurrencies);
  return isPointsCurrency(currency) || pointsList.includes(currency);
}

export function normalizePointsTaxes(params: {
  isPoints: boolean;
  isBooked: boolean;
  incomingAmount?: number | null;
  incomingCurrency?: string | null;
  existingAmount?: number | null;
  existingCurrency?: string | null;
  defaultCurrency: string;
}): { taxesAmount: number | null; taxesCurrency: string | null } {
  if (!params.isPoints || !params.isBooked) {
    return { taxesAmount: null, taxesCurrency: null };
  }

  const fallbackCurrency = (params.existingCurrency || params.defaultCurrency || 'USD').trim().toUpperCase();

  if (params.incomingAmount !== undefined) {
    if (params.incomingAmount !== null && params.incomingAmount > 0) {
      return {
        taxesAmount: params.incomingAmount,
        taxesCurrency: (params.incomingCurrency || fallbackCurrency).trim().toUpperCase(),
      };
    }
    return { taxesAmount: null, taxesCurrency: null };
  }

  if (params.existingAmount !== null && params.existingAmount !== undefined && params.existingAmount > 0) {
    return {
      taxesAmount: params.existingAmount,
      taxesCurrency: (params.incomingCurrency || fallbackCurrency).trim().toUpperCase(),
    };
  }

  return { taxesAmount: null, taxesCurrency: null };
}