import { Flight } from '@/types';
import type { AlertPayload } from './alertLayout';
import { buildPriceAlert, PriceAlertDetails } from './priceAlert';

export function formatPriceDropAlert(
  flight: Flight,
  newPrice: number,
  details?: PriceAlertDetails,
  currency: string = 'USD',
  appBaseUrl?: string | null
): AlertPayload {
  return buildPriceAlert('drop', flight, newPrice, details, currency, appBaseUrl);
}
