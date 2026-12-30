import { InboxEmailItem, Flight, Settings } from '../../../types';
import { inboxEmailsDb } from '../../../db/inboxEmails';
import { flightDb } from '../../../db/flights';
import { historyDb } from '../../../db/history';
import { isValidAirlineCode } from '../../../utils/airline';
import { extractIsoDatePrefix, getTodayDateString } from '../../../utils/date';
import { parseFlightLegs, serializeFlightLegs } from '../../../utils/flightLegs';
import { isPointsCurrency } from '../../../utils/format';
import { normalizeBookingAmounts } from '../../../utils/purchaseMath';
import { resolveServiceReturnAirports } from '../../flights/returnAirports';
import { parseConfiguredPointsCurrencies, resolvePointsCurrencyLabel } from '../pointsMatcher';
import type { ApplyInboxEmailResult } from '../inboxApplier';

export function applyNewBookingEvent(
  emailId: number,
  item: InboxEmailItem,
  settings: Settings,
  passengers?: number
): ApplyInboxEmailResult {
  const parsedLegs = parseFlightLegs(item.legs);
  const serializedLegs = serializeFlightLegs(parsedLegs);

  const origin = (
    item.origin ||
    (parsedLegs.length >= 2 ? parsedLegs[0].origin : '')
  )
    .trim()
    .toUpperCase();
  const destination = (
    item.destination ||
    (parsedLegs.length >= 2 ? parsedLegs[parsedLegs.length - 1].destination : '')
  )
    .trim()
    .toUpperCase();
  const departureDate = (item.departureDate || '').trim();
  const returnDate = (item.returnDate || '').trim();
  const isRoundTrip =
    item.tripType === 'round_trip' &&
    /^\d{4}-\d{2}-\d{2}$/.test(returnDate) &&
    returnDate >= departureDate;

  const parsedReturnLegs = isRoundTrip ? parseFlightLegs(item.returnLegs) : [];
  const serializedReturnLegs = isRoundTrip ? serializeFlightLegs(parsedReturnLegs) : null;

  const rawReturnCarrier = (
    item.returnAirline ||
    (parsedReturnLegs.length >= 2 ? parsedReturnLegs[0].airline : '')
  )
    .trim()
    .toUpperCase();
  const validReturnCarrier = isValidAirlineCode(rawReturnCarrier) ? rawReturnCarrier : null;
  const rawReturnFlightNum = (
    item.returnFlightNumber ||
    (parsedReturnLegs.length >= 2 ? parsedReturnLegs[0].flightNumber : '')
  )
    .trim()
    .replace(/\D+/g, '');

  if (!/^[A-Z]{3}$/.test(origin)) {
    throw new Error('Origin 3-letter IATA airport code is required. Click "Edit Before Adding" to complete it.');
  }
  if (!/^[A-Z]{3}$/.test(destination)) {
    throw new Error('Destination 3-letter IATA airport code is required. Click "Edit Before Adding" to complete it.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    throw new Error('Departure date (YYYY-MM-DD) is required. Click "Edit Before Adding" to complete it.');
  }

  const rawCarrier = (
    item.airline ||
    (parsedLegs.length >= 2 ? parsedLegs[0].airline : '')
  )
    .trim()
    .toUpperCase();
  const validCarrier = isValidAirlineCode(rawCarrier) ? rawCarrier : null;
  const rawFlightNum = (
    item.flightNumber ||
    (parsedLegs.length >= 2 ? parsedLegs[0].flightNumber : '')
  )
    .trim()
    .replace(/\D+/g, '');
  const hasSpecificFlight = Boolean((validCarrier && rawFlightNum) || parsedLegs.length >= 2);

  const cleanPnr = item.pnr ? item.pnr.trim().toUpperCase() : null;
  const rawOperatingPnr = item.operatingPnr ? item.operatingPnr.trim().toUpperCase() : null;
  const cleanOperatingPnr =
    rawOperatingPnr && rawOperatingPnr !== cleanPnr ? rawOperatingPnr : null;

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
    extractIsoDatePrefix(item.transactionDate) ||
    extractIsoDatePrefix(item.emailDate) ||
    getTodayDateString(settings.timezone);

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
      const targetPax = watchedTarget.passengers ?? 1;
      const normalizedWatchedAmounts = normalizeBookingAmounts({
        isPoints: isPointsBooking,
        passengers: targetPax,
        inputScale: targetPax > 1 ? 'group_total' : 'per_person',
        totalPaid: item.price,
        nonFareExtras: item.nonFareExtrasAmount,
      });
      const watchedPaidBase = normalizedWatchedAmounts.perPersonBaseFare;
      const watchedExtras = normalizedWatchedAmounts.perPersonExtras;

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
        ...(isRoundTrip
          ? {
              tripType: 'round_trip' as const,
              returnDate,
              returnDepartureTime: item.returnDepartureTime || watchedTarget.returnDepartureTime || null,
              returnArrivalTime: item.returnArrivalTime || watchedTarget.returnArrivalTime || null,
              returnAirline: validReturnCarrier || watchedTarget.returnAirline || null,
              returnFlightNumber: rawReturnFlightNum || watchedTarget.returnFlightNumber || null,
              returnLegs: serializedReturnLegs ?? watchedTarget.returnLegs ?? null,
            }
          : {}),
        ...resolveServiceReturnAirports({
          tripType: isRoundTrip ? 'round_trip' : watchedTarget.tripType ?? 'one_way',
          origin,
          destination,
          returnOrigin: isRoundTrip ? item.returnOrigin ?? null : undefined,
          returnDestination: isRoundTrip ? item.returnDestination ?? null : undefined,
          returnLegs: parsedReturnLegs,
          saved: watchedTarget,
          singleAirportOnly: true,
        }),
        origin,
        destination,
        departureDate,
        departureTime: item.departureTime || watchedTarget.departureTime || null,
        arrivalTime: item.arrivalTime || watchedTarget.arrivalTime || null,
        airline: effectiveAirline,
        bookingAirline: validCarrier || watchedTarget.bookingAirline || effectiveAirline,
        flightNumber: effectiveFlightNumber,
        legs: serializedLegs ?? watchedTarget.legs ?? null,
        pnr: cleanPnr ?? watchedTarget.pnr,
        operatingPnr: cleanOperatingPnr ?? watchedTarget.operatingPnr ?? null,
        fareTier,
        cabinClass,
        baselinePrice:
          watchedTarget.baselinePrice > 0 ? watchedTarget.baselinePrice : watchedPaidBase,
        purchasePrice: watchedPaidBase,
        originalPurchasePrice: watchedPaidBase,
        nonFareExtrasAmount: watchedExtras,
        currentPrice: watchedPaidBase ?? watchedTarget.currentPrice,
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

      historyDb.insert(watchedTarget.id, watchedPaidBase, 'Booked', {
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
          nonFareExtrasAmount: watchedExtras,
          taxesAmount: normalizedTaxesAmount,
          taxesCurrency: normalizedTaxesCurrency,
        }),
        sourceUsed: isPointsBooking ? 'Price Paid' : 'Email Scanner',
      });

      const updatedWatched = flightDb.getById(watchedTarget.id);
      if (updatedWatched) {
        // Schedule an asynchronous background market check instead of blocking the approval request
        const nextCheck =
          effectiveIsManual === 1 || updatedWatched.isPaused === 1
            ? null
            : new Date().toISOString();
        flightDb.updateNextCheckAt(watchedTarget.id, nextCheck);
      }

      inboxEmailsDb.markApplied(emailId);
      return {
        emailId,
        flightId: watchedTarget.id,
        eventType: 'new_booking',
      };
    }
  }

  const newFlightPax = passengers ?? settings.defaultPassengers ?? 1;
  const normalizedNewAmounts = normalizeBookingAmounts({
    isPoints: isPointsBooking,
    passengers: newFlightPax,
    inputScale: newFlightPax > 1 ? 'group_total' : 'per_person',
    totalPaid: item.price,
    nonFareExtras: item.nonFareExtrasAmount,
  });
  const paidPrice = normalizedNewAmounts.perPersonBaseFare;
  const nonFareExtrasAmount = normalizedNewAmounts.perPersonExtras;
  const initialBaseline = paidPrice;

  const newFlightId = flightDb.create({
    searchMode,
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    origin,
    destination,
    departureDate,
    departureTime: item.departureTime || null,
    arrivalTime: item.arrivalTime || null,
    returnDate: isRoundTrip ? returnDate : null,
    returnDepartureTime: isRoundTrip ? item.returnDepartureTime || null : null,
    returnArrivalTime: isRoundTrip ? item.returnArrivalTime || null : null,
    airline: airlineCode,
    bookingAirline: validCarrier || null,
    flightNumber: hasSpecificFlight ? rawFlightNum : null,
    legs: serializedLegs,
    returnAirline: isRoundTrip ? validReturnCarrier : null,
    returnFlightNumber: isRoundTrip && rawReturnFlightNum ? rawReturnFlightNum : null,
    returnLegs: serializedReturnLegs,
    ...resolveServiceReturnAirports({
      tripType: isRoundTrip ? 'round_trip' : 'one_way',
      origin,
      destination,
      returnOrigin: item.returnOrigin,
      returnDestination: item.returnDestination,
      returnLegs: parsedReturnLegs,
      singleAirportOnly: true,
    }),
    includedAirlines: !hasSpecificFlight && validCarrier ? validCarrier : null,
    excludedAirlines: null,
    pnr: cleanPnr,
    operatingPnr: cleanOperatingPnr,
    fareTier,
    cabinClass,
    passengers: newFlightPax,
    carryOnBags: settings.defaultCarryOnBags ?? 0,
    checkedBags: settings.defaultCheckedBags ?? 0,
    estimateStandardWithBag: settings.defaultEstimateStandardWithBag ?? 1,
    baselinePrice: initialBaseline,
    purchasePrice: paidPrice,
    originalPurchasePrice: paidPrice,
    nonFareExtrasAmount,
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
      nonFareExtrasAmount,
      taxesAmount: normalizedTaxesAmount,
      taxesCurrency: normalizedTaxesCurrency,
    }),
    sourceUsed: isPointsBooking ? 'Price Paid' : 'Email Scanner',
  });

  inboxEmailsDb.markApplied(emailId);
  return {
    emailId,
    flightId: newFlightId,
    eventType: 'new_booking',
  };
}