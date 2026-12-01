import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { isValidAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { getTodayDateString } from '@/utils/date';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { isPointsCurrency } from '@/utils/format';
import { Flight, FlightStatus, TrackedFlightLeg } from '@/types';
import { FlightServiceError } from './errors';
import { isFlightPointsCurrency, normalizePointsTaxes } from './helpers';

export interface UpdateFlightPatch
  extends Partial<Omit<Flight, 'id' | 'legs' | 'airline' | 'baselinePrice' | 'createdAt' | 'updatedAt'>> {
  airline?: string | null;
  baselinePrice?: number | null;
  legs?: TrackedFlightLeg[] | null;
}

export function updateFlight(
  id: number,
  patch: UpdateFlightPatch,
  options?: { mode?: 'replace' | 'patch' }
): Flight {
  const existing = flightDb.getById(id);
  if (!existing) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  const mode = options?.mode ?? 'patch';
  const settings = settingsDb.get();
  const defaultCurrency = (settings.currency || 'USD').trim();

  if (patch.departureDate !== undefined) {
    const todayStr = getTodayDateString(settings.timezone);
    if (patch.departureDate < todayStr) {
      throw new FlightServiceError(400, 'bad_request', 'Departure date cannot be in the past.');
    }
  }

  const normalizedPatchLegs =
    patch.legs !== undefined
      ? (Array.isArray(patch.legs) && patch.legs.length >= 2 ? patch.legs : null)
      : undefined;
  const serializedPatchLegs =
    normalizedPatchLegs !== undefined ? serializeFlightLegs(normalizedPatchLegs) : undefined;

  const effectiveSearchMode = patch.searchMode ?? existing.searchMode;
  const effectiveAirline = normalizedPatchLegs
    ? normalizedPatchLegs[0].airline
    : patch.airline !== undefined
    ? patch.airline
    : existing.airline;
  const effectiveFlightNumber = normalizedPatchLegs
    ? normalizedPatchLegs[0].flightNumber
    : patch.flightNumber !== undefined
    ? patch.flightNumber
    : existing.flightNumber;
  const effectiveOrigin = normalizedPatchLegs
    ? normalizedPatchLegs[0].origin
    : patch.origin !== undefined
    ? patch.origin
    : existing.origin;
  const effectiveDestination = normalizedPatchLegs
    ? normalizedPatchLegs[normalizedPatchLegs.length - 1].destination
    : patch.destination !== undefined
    ? patch.destination
    : existing.destination;
  const effectiveMonitorRouteAlt =
    patch.monitorRouteAlternatives !== undefined
      ? patch.monitorRouteAlternatives
      : existing.monitorRouteAlternatives ?? 0;

  if (effectiveSearchMode === 'FlightNumber') {
    const cleanCarrier = (effectiveAirline || '').trim().toUpperCase();
    if (!isValidAirlineCode(cleanCarrier)) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'Valid 2-character IATA carrier code is required when searchMode is FlightNumber.'
      );
    }
    if (!effectiveFlightNumber || !effectiveFlightNumber.trim()) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'flightNumber is required when searchMode is FlightNumber.'
      );
    }
    if (effectiveMonitorRouteAlt !== 1) {
      if (effectiveOrigin && (!/^[A-Z]{3}$/.test(effectiveOrigin) || isMetroCode(effectiveOrigin))) {
        throw new FlightServiceError(
          400,
          'bad_request',
          'origin must be a single 3-letter IATA airport code unless monitorRouteAlternatives is 1.'
        );
      }
      if (effectiveDestination && (!/^[A-Z]{3}$/.test(effectiveDestination) || isMetroCode(effectiveDestination))) {
        throw new FlightServiceError(
          400,
          'bad_request',
          'destination must be a single 3-letter IATA airport code unless monitorRouteAlternatives is 1.'
        );
      }
    }
  }

  const effectiveCurrency = patch.currency !== undefined ? patch.currency : existing.currency;
  const isPointsFlight = isFlightPointsCurrency(effectiveCurrency, settings);
  const effectiveIsManual = isPointsFlight
    ? 1
    : patch.isManual !== undefined
    ? patch.isManual
    : existing.isManual ?? 0;

  if (
    mode === 'patch' &&
    effectiveIsManual === 1 &&
    patch.status !== undefined &&
    patch.status !== 'Paused' &&
    patch.status !== 'Past'
  ) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Automated tracking cannot be enabled or resumed for Manual or Points flights.'
    );
  }

  const newPurchasePrice = patch.purchasePrice !== undefined ? patch.purchasePrice : existing.purchasePrice;
  const isBooked = Boolean((newPurchasePrice && newPurchasePrice > 0) || patch.pnr || existing.pnr);

  const { taxesAmount, taxesCurrency } = normalizePointsTaxes({
    isPoints: isPointsFlight,
    isBooked: true,
    incomingAmount: patch.taxesAmount,
    incomingCurrency: patch.taxesCurrency,
    existingAmount: existing.taxesAmount,
    existingCurrency: existing.taxesCurrency,
    defaultCurrency,
  });

  const nextStatus: FlightStatus =
    isPointsFlight || effectiveIsManual === 1
      ? patch.status === 'Past'
        ? 'Past'
        : 'Paused'
      : patch.status ?? existing.status;

  const isRebooked =
    mode === 'replace' &&
    existing.purchasePrice !== null &&
    existing.purchasePrice !== undefined &&
    newPurchasePrice !== null &&
    newPurchasePrice !== undefined &&
    newPurchasePrice !== existing.purchasePrice;

  const resolvedBaseline =
    mode === 'replace'
      ? (existing.baselinePrice > 0 ? existing.baselinePrice : (existing.purchasePrice || newPurchasePrice || 0))
      : (patch.baselinePrice ?? existing.baselinePrice);

  db.transaction(() => {
    if (isRebooked && newPurchasePrice !== null) {
      const creditClaimed = Math.max(0, existing.purchasePrice! - newPurchasePrice);
      historyDb.insert(id, newPurchasePrice, 'Booked', {
        airline: effectiveAirline || existing.airline,
        flightNumber: effectiveFlightNumber || existing.flightNumber,
        metadata: JSON.stringify({
          milestone: 'Rebooked Flight',
          previousPrice: existing.purchasePrice,
          newPrice: newPurchasePrice,
          creditClaimed,
        }),
        sourceUsed: 'Price Paid',
      });
      flightDb.updatePrice(id, newPurchasePrice);
    }

    flightDb.update(id, {
      ...patch,
      baselinePrice: resolvedBaseline,
      purchasePrice: newPurchasePrice,
      origin: effectiveOrigin ?? null,
      destination: effectiveDestination ?? null,
      airline: effectiveAirline ?? '',
      bookingAirline:
        patch.bookingAirline !== undefined
          ? (patch.bookingAirline || effectiveAirline || existing.airline || null)
          : (existing.bookingAirline || effectiveAirline || existing.airline || null),
      flightNumber: effectiveFlightNumber ?? null,
      legs: serializedPatchLegs !== undefined ? serializedPatchLegs : (existing.legs ?? null),
      currency: effectiveCurrency ?? null,
      taxesAmount,
      taxesCurrency,
      isManual: effectiveIsManual,
      status: nextStatus,
      monitorRouteAlternatives:
        effectiveIsManual === 1 || nextStatus === 'Paused' ? 0 : effectiveMonitorRouteAlt,
      priceTrackingDirection: patch.priceTrackingDirection ?? existing.priceTrackingDirection ?? (isBooked ? 'drop' : 'drop'),
    });
  })();

  return flightDb.getById(id)!;
}

export function updateFlightStatus(id: number, status: FlightStatus): FlightStatus {
  const flight = flightDb.getById(id);
  if (!flight) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  const isManualOrPoints = flight.isManual === 1 || isPointsCurrency(flight.currency);
  if (isManualOrPoints && status !== 'Paused' && status !== 'Past') {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Automated tracking cannot be resumed for Manual or Points flights. Edit the flight to switch back to automated Cash tracking.'
    );
  }

  flightDb.updateStatus(id, status);
  return status;
}