import { Settings } from '@/types';
import { isPointsCurrency } from '@/utils/format';

export function parsePointsCurrencies(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((item): item is string => typeof item === 'string');
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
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