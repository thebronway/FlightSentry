import { EmailQueueItem, Flight, Settings } from '../../../types';
import { emailQueueDb } from '../../../db/emailQueue';
import { flightDb } from '../../../db/flights';
import { historyDb } from '../../../db/history';
import { isValidAirlineCode } from '../../../utils/airline';
import { getTodayDateString } from '../../../utils/date';
import { isPointsCurrency } from '../../../utils/format';
import { calculateNextCheck } from '../../../utils/queue';
import { parseConfiguredPointsCurrencies, resolvePointsCurrencyLabel } from '../pointsMatcher';
import type { ApplyQueueItemResult } from '../queueApplier';

export function applyNewBookingEvent(
  queueItemId: number,
  item: EmailQueueItem,
  settings: Settings
): ApplyQueueItemResult {
  const origin = (item.origin || '').trim().toUpperCase();
  const destination = (item.destination || '').trim().toUpperCase();
  const departureDate = (item.departureDate || '').trim();

  if (!/^[A-Z]{3}$/.test(origin)) {
    throw new Error('Origin 3-letter IATA airport code is required. Click "Edit Before Adding" to complete it.');
  }
  if (!/^[A-Z]{3}$/.test(destination)) {
    throw new Error('Destination 3-letter IATA airport code is required. Click "Edit Before Adding" to complete it.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    throw new Error('Departure date (YYYY-MM-DD) is required. Click "Edit Before Adding" to complete it.');
  }

  const rawCarrier = (item.airline || '').trim().toUpperCase();
  const validCarrier = isValidAirlineCode(rawCarrier) ? rawCarrier : null;
  const rawFlightNum = (item.flightNumber || '').trim().replace(/\D+/g, '');
  const hasSpecificFlight = Boolean(validCarrier && rawFlightNum);

  const configuredPoints = parseConfiguredPointsCurrencies(settings.pointsCurrencies);
  const isPointsBooking = Boolean(
    item.isPoints === 1 ||
      isPointsCurrency(item.currency) ||
      (item.currency && configuredPoints.includes(item.currency))
  );

  if (isPointsBooking && !hasSpecificFlight) {
    throw new Error(
      'Points bookings require a valid 2-letter carrier code and flight number. Click "Edit Before Adding" to complete them.'
    );
  }

  const searchMode: Flight['searchMode'] = hasSpecificFlight ? 'FlightNumber' : 'Route';
  const airlineCode = validCarrier || 'MANUAL';
  const isManual = isPointsBooking || !validCarrier ? 1 : 0;

  if (typeof item.price !== 'number' || Number.isNaN(item.price) || item.price <= 0) {
    throw new Error(
      isPointsBooking
        ? 'Points redeemed must be greater than 0. Click "Edit Before Adding" to enter your points cost.'
        : 'Paid fare must be greater than 0. Click "Edit Before Adding" to enter the price you paid.'
    );
  }

  const paidPrice = item.price;
  const initialBaseline = paidPrice;

  const cabinClass = item.cabinClass || settings.defaultCabinClass || 'economy';
  const fareTier = item.fareTier || settings.defaultFareTier || 'Standard';

  const currency = isPointsBooking
    ? resolvePointsCurrencyLabel({
        detectedProgramLabel: item.currency,
        airlineCode: validCarrier,
        configuredCurrencies: configuredPoints,
      })
    : (item.currency || settings.currency || 'USD').trim().toUpperCase();

  const bookingDate =
    item.transactionDate && /^\d{4}-\d{2}-\d{2}/.test(item.transactionDate)
      ? item.transactionDate.slice(0, 10)
      : item.emailDate && /^\d{4}-\d{2}-\d{2}/.test(item.emailDate)
      ? item.emailDate.slice(0, 10)
      : getTodayDateString(settings.timezone);

  const normalizedTaxesAmount =
    isPointsBooking &&
    typeof item.taxesAmount === 'number' &&
    !Number.isNaN(item.taxesAmount) &&
    item.taxesAmount > 0
      ? item.taxesAmount
      : null;
  const normalizedTaxesCurrency = normalizedTaxesAmount
    ? (item.taxesCurrency || settings.currency || 'USD').trim().toUpperCase()
    : null;

  if (item.matchedFlightId) {
    const watchedTarget = flightDb.getById(item.matchedFlightId);
    if (watchedTarget && watchedTarget.status !== 'Past') {
      const effectiveAirline = validCarrier || watchedTarget.airline || 'MANUAL';
      const effectiveFlightNumber = hasSpecificFlight
        ? rawFlightNum
        : watchedTarget.flightNumber || null;
      const effectiveSearchMode: Flight['searchMode'] = effectiveFlightNumber
        ? 'FlightNumber'
        : watchedTarget.searchMode;
      const effectiveIsManual = isPointsBooking || watchedTarget.isManual === 1 ? 1 : 0;

      flightDb.update(watchedTarget.id, {
        searchMode: effectiveSearchMode,
        origin,
        destination,
        departureDate,
        departureTime: item.departureTime || watchedTarget.departureTime || null,
        arrivalTime: item.arrivalTime || watchedTarget.arrivalTime || null,
        airline: effectiveAirline,
        bookingAirline: validCarrier || watchedTarget.bookingAirline || effectiveAirline,
        flightNumber: effectiveFlightNumber,
        pnr: item.pnr ? item.pnr.trim().toUpperCase() : watchedTarget.pnr,
        fareTier,
        cabinClass,
        baselinePrice:
          watchedTarget.baselinePrice > 0 ? watchedTarget.baselinePrice : initialBaseline,
        purchasePrice: paidPrice,
        originalPurchasePrice: paidPrice,
        currentPrice: paidPrice ?? watchedTarget.currentPrice,
        currency,
        taxesAmount: normalizedTaxesAmount,
        taxesCurrency: normalizedTaxesCurrency,
        bookingDate,
        priceTrackingDirection: 'drop',
        isManual: effectiveIsManual ? 1 : 0,
        disableNotifications: effectiveIsManual === 1 ? 1 : watchedTarget.disableNotifications,
        status: 'Booked',
        wasBooked: 1,
        isPaused: effectiveIsManual === 1 || watchedTarget.isPaused === 1 ? 1 : 0,
        monitorRouteAlternatives:
          effectiveIsManual === 1 || watchedTarget.isPaused === 1
            ? 0
            : watchedTarget.searchMode === 'Route'
            ? 1
            : watchedTarget.monitorRouteAlternatives,
      });

      historyDb.insert(watchedTarget.id, initialBaseline, 'Booked', {
        airline: validCarrier,
        flightNumber: effectiveFlightNumber,
        metadata: JSON.stringify({
          milestone: isPointsBooking ? 'Purchased Flight (Points)' : 'Purchased Flight',
          source: 'email_scanner',
          accountLabel: item.accountLabel,
          messageId: item.messageId || null,
          emailSubject: item.emailSubject || null,
          pnr: item.pnr || null,
          departureTime: item.departureTime || null,
          arrivalTime: item.arrivalTime || null,
          pointsCurrency: isPointsBooking ? currency : null,
          taxesAmount: normalizedTaxesAmount,
          taxesCurrency: normalizedTaxesCurrency,
        }),
        sourceUsed: isPointsBooking ? 'Price Paid' : 'Email Scanner',
      });

      const updatedWatched = flightDb.getById(watchedTarget.id);
      if (updatedWatched) {
        const nextCheck =
          effectiveIsManual === 1 || updatedWatched.isPaused === 1
            ? null
            : calculateNextCheck(updatedWatched, settings);
        flightDb.updateNextCheckAt(watchedTarget.id, nextCheck);
      }

      emailQueueDb.markApplied(queueItemId);
      return {
        queueItemId,
        flightId: watchedTarget.id,
        eventType: 'new_booking',
      };
    }
  }

  const newFlightId = flightDb.create({
    searchMode,
    origin,
    destination,
    departureDate,
    departureTime: item.departureTime || null,
    arrivalTime: item.arrivalTime || null,
    airline: airlineCode,
    bookingAirline: validCarrier || null,
    flightNumber: hasSpecificFlight ? rawFlightNum : null,
    includedAirlines: !hasSpecificFlight && validCarrier ? validCarrier : null,
    excludedAirlines: null,
    pnr: item.pnr ? item.pnr.trim().toUpperCase() : null,
    fareTier,
    cabinClass,
    baselinePrice: initialBaseline,
    purchasePrice: paidPrice,
    originalPurchasePrice: paidPrice,
    targetPrice: null,
    currentPrice: initialBaseline,
    minDropDollar: null,
    minDropPercent: null,
    notes: null,
    scheduleOverride: null,
    disableNotifications: isPointsBooking ? 1 : 0,
    nextCheckAt: isManual ? null : new Date().toISOString(),
    status: 'Booked',
    isPaused: isManual ? 1 : 0,
    earliestDeparture: null,
    latestDeparture: null,
    noRedeye: 0,
    priceTrackingDirection: 'drop',
    minIncreaseDollar: null,
    minIncreasePercent: null,
    maxStops: null,
    currency,
    taxesAmount: normalizedTaxesAmount,
    taxesCurrency: normalizedTaxesCurrency,
    monitorRouteAlternatives: 0,
    bookingDate,
    isManual: isManual ? 1 : 0,
    maxLayoverMinutes: null,
    excludedConnectingAirports: null,
    maxTotalDurationMinutes: null,
  });

  historyDb.insert(newFlightId, initialBaseline, 'Booked', {
    airline: validCarrier,
    flightNumber: hasSpecificFlight ? rawFlightNum : null,
    metadata: JSON.stringify({
      milestone: isPointsBooking ? 'Purchased Flight (Points)' : 'Imported from Email',
      source: 'email_scanner',
      accountLabel: item.accountLabel,
      messageId: item.messageId || null,
      emailSubject: item.emailSubject || null,
      pnr: item.pnr || null,
      departureTime: item.departureTime || null,
      arrivalTime: item.arrivalTime || null,
      pointsCurrency: isPointsBooking ? currency : null,
      taxesAmount: normalizedTaxesAmount,
      taxesCurrency: normalizedTaxesCurrency,
    }),
    sourceUsed: isPointsBooking ? 'Price Paid' : 'Email Scanner',
  });

  emailQueueDb.markApplied(queueItemId);
  return {
    queueItemId,
    flightId: newFlightId,
    eventType: 'new_booking',
  };
}