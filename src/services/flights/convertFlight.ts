import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { calculateNextCheck } from '@/utils/queue';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { getTodayDateString } from '@/utils/date';
import { Flight, TrackedFlightLeg } from '@/types';
import { FlightServiceError } from './errors';
import { isFlightPointsCurrency, normalizePointsTaxes } from './helpers';

export interface ConvertFlightInput {
  purchasePrice: number;
  airline?: string | null;
  flightNumber?: string | null;
  legs?: TrackedFlightLeg[] | null;
  bookingDate?: string | null;
  pnr?: string | null;
  currency?: string | null;
  taxesAmount?: number | null;
  taxesCurrency?: string | null;
  monitorRouteAlternatives?: number;
  origin?: string | null;
  destination?: string | null;
  includedAirlines?: string | null;
  excludedAirlines?: string | null;
  maxStops?: number | null;
  earliestDeparture?: string | null;
  latestDeparture?: string | null;
  noRedeye?: number;
  maxLayoverMinutes?: number | null;
  excludedConnectingAirports?: string | null;
  maxTotalDurationMinutes?: number | null;
  includedAlliances?: string | null;
  excludedAlliances?: string | null;
}

export function convertFlightToBooked(id: number, input: ConvertFlightInput): Flight {
  const existing = flightDb.getById(id);
  if (!existing) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  if (existing.status === 'Past') {
    throw new FlightServiceError(400, 'bad_request', 'Past flights cannot be converted to Booked.');
  }

  const settings = settingsDb.get();
  const defaultCurrency = (settings.currency || 'USD').trim();
  const todayStr = getTodayDateString(settings.timezone);
  const effectiveBookingDate =
    input.bookingDate && input.bookingDate.trim()
      ? input.bookingDate.trim()
      : existing.bookingDate || todayStr;

  if (effectiveBookingDate > todayStr) {
    throw new FlightServiceError(400, 'bad_request', 'Booking date cannot be in the future.');
  }

  const normalizedLegs = Array.isArray(input.legs) && input.legs.length >= 2 ? input.legs : null;
  const serializedLegs = serializeFlightLegs(normalizedLegs);
  const cleanAirline = normalizedLegs
    ? normalizedLegs[0].airline.trim().toUpperCase()
    : (input.airline || '').trim().toUpperCase();
  const cleanFlightNumber = normalizedLegs
    ? normalizedLegs[0].flightNumber.trim()
    : input.flightNumber
    ? input.flightNumber.trim()
    : null;
  const cleanPnr = input.pnr ? input.pnr.trim().toUpperCase() : null;

  const searchMode = cleanFlightNumber || normalizedLegs ? 'FlightNumber' : existing.searchMode;
  const effectiveCurrency = input.currency || existing.currency;
  const isPointsBooking = isFlightPointsCurrency(effectiveCurrency, settings);
  const effectiveIsManual = isPointsBooking ? 1 : (existing.isManual ?? 0);

  const { taxesAmount, taxesCurrency } = normalizePointsTaxes({
    isPoints: isPointsBooking,
    isBooked: true,
    incomingAmount: input.taxesAmount,
    incomingCurrency: input.taxesCurrency,
    defaultCurrency,
  });

  const effectiveOrigin = normalizedLegs
    ? normalizedLegs[0].origin
    : input.origin
    ? input.origin.trim().toUpperCase()
    : existing.origin;
  const effectiveDestination = normalizedLegs
    ? normalizedLegs[normalizedLegs.length - 1].destination
    : input.destination
    ? input.destination.trim().toUpperCase()
    : existing.destination;

  db.transaction(() => {
    flightDb.update(id, {
      status: effectiveIsManual === 1 || existing.status === 'Paused' ? 'Paused' : 'Booked',
      isManual: effectiveIsManual,
      disableNotifications: effectiveIsManual === 1 ? 1 : existing.disableNotifications,
      purchasePrice: input.purchasePrice,
      originalPurchasePrice: existing.originalPurchasePrice ?? input.purchasePrice,
      bookingDate: effectiveBookingDate,
      priceTrackingDirection: 'drop',
      airline: cleanAirline,
      bookingAirline: existing.bookingAirline || cleanAirline,
      flightNumber: cleanFlightNumber,
      legs: serializedLegs,
      pnr: cleanPnr,
      searchMode,
      currency: effectiveCurrency,
      taxesAmount,
      taxesCurrency,
      monitorRouteAlternatives:
        effectiveIsManual === 1
          ? 0
          : input.monitorRouteAlternatives !== undefined
          ? input.monitorRouteAlternatives
          : 1,
      origin: effectiveOrigin,
      destination: effectiveDestination,
      includedAirlines: input.includedAirlines !== undefined ? input.includedAirlines : existing.includedAirlines,
      excludedAirlines: input.excludedAirlines !== undefined ? input.excludedAirlines : existing.excludedAirlines,
      maxStops: input.maxStops !== undefined ? input.maxStops : existing.maxStops,
      earliestDeparture: input.earliestDeparture !== undefined ? input.earliestDeparture : existing.earliestDeparture,
      latestDeparture: input.latestDeparture !== undefined ? input.latestDeparture : existing.latestDeparture,
      noRedeye: input.noRedeye !== undefined ? input.noRedeye : existing.noRedeye,
      maxLayoverMinutes: input.maxLayoverMinutes !== undefined ? input.maxLayoverMinutes : existing.maxLayoverMinutes,
      excludedConnectingAirports:
        input.excludedConnectingAirports !== undefined
          ? input.excludedConnectingAirports
          : existing.excludedConnectingAirports,
      maxTotalDurationMinutes:
        input.maxTotalDurationMinutes !== undefined
          ? input.maxTotalDurationMinutes
          : existing.maxTotalDurationMinutes,
      includedAlliances: input.includedAlliances !== undefined ? input.includedAlliances : existing.includedAlliances,
      excludedAlliances: input.excludedAlliances !== undefined ? input.excludedAlliances : existing.excludedAlliances,
    });

    historyDb.insert(id, input.purchasePrice, 'Booked', {
      airline: cleanAirline,
      flightNumber: cleanFlightNumber,
      metadata: JSON.stringify({
        milestone: isPointsBooking ? 'Purchased Flight (Points)' : 'Purchased Flight',
        pnr: cleanPnr,
        legs: normalizedLegs || undefined,
        taxesAmount,
        taxesCurrency,
      }),
      sourceUsed: 'Price Paid',
    });

    const updated = flightDb.getById(id);
    if (updated) {
      const nextCheckAt = calculateNextCheck(updated, settings);
      flightDb.updateNextCheckAt(id, nextCheckAt);
    }
  })();

  return flightDb.getById(id)!;
}