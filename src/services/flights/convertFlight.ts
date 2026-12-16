import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { cleanFlightNumber, isValidAirlineCode, normalizeAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { getTodayDateString } from '@/utils/date';
import { parseItineraryMetadata } from '@/utils/flightHelpers';
import { matchesCodeshareDesignator, matchesTrackedFlightLegs, serializeFlightLegs } from '@/utils/flightLegs';
import { projectHistoryExcludingIgnored, removeIgnoredRule } from '@/utils/ignoredItineraries';
import { calculateNextCheck } from '@/utils/queue';
import { computeArrivalDayOffset, normalizeScheduleTime } from '@/utils/scheduleTime';
import { Flight, RouteItinerary, TrackedFlightLeg } from '@/types';
import { PurchaseInputScale } from '@/utils/purchaseMath';
import { FlightServiceError } from './errors';
import { isFlightPointsCurrency, normalizePointsTaxes, resolveServiceBookingAmounts } from './helpers';

export type ConvertTargetMode = 'booked' | 'flight_watch' | 'route_watch';

export interface ConvertFlightInput {
  targetMode?: ConvertTargetMode;
  purchasePrice?: number | null;
  totalPaid?: number | null;
  nonFareExtrasAmount?: number | null;
  purchaseInputScale?: PurchaseInputScale;
  observedPrice?: number | null;
  keepOriginalBaseline?: boolean;
  airline?: string | null;
  flightNumber?: string | null;
  legs?: TrackedFlightLeg[] | null;
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: TrackedFlightLeg[] | null;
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
}

function findMatchingLatestItinerary(
  latestMetadata: string | null | undefined,
  cleanAirline: string,
  cleanFlightNum: string | null,
  normalizedLegs: TrackedFlightLeg[] | null
): RouteItinerary | null {
  const itineraries = parseItineraryMetadata(latestMetadata);
  if (itineraries.length === 0) return null;

  const sorted = [...itineraries]
    .filter((it) => typeof it.price === 'number' && it.price > 0)
    .sort((a, b) => a.price - b.price);

  return (
    sorted.find((it) => {
      if (normalizedLegs && normalizedLegs.length >= 2) {
        return (
          Array.isArray(it.legs) &&
          it.legs.length === normalizedLegs.length &&
          matchesTrackedFlightLegs(it.legs, normalizedLegs, it.codeshares)
        );
      }
      if (!cleanFlightNum) return false;
      const topCarrier = normalizeAirlineCode(it.airline || '', it.flightNumber);
      const topNum = cleanFlightNumber(it.flightNumber || '', topCarrier);
      if (topCarrier === cleanAirline && topNum === cleanFlightNum) return true;
      if (matchesCodeshareDesignator(it.codeshares, cleanAirline, cleanFlightNum)) return true;
      if (Array.isArray(it.legs) && it.legs.length > 0) {
        return it.legs.some((leg) => {
          const legCarrier = normalizeAirlineCode(leg.airline || '', leg.flightNumber);
          const legNum = cleanFlightNumber(leg.flightNumber || '', legCarrier);
          return legCarrier === cleanAirline && legNum === cleanFlightNum;
        });
      }
      return false;
    }) || null
  );
}

function assertSinglePhysicalAirportIfNoAlternatives(
  monitorAlternatives: 0 | 1,
  origin?: string | null,
  destination?: string | null
): void {
  if (monitorAlternatives === 1) return;
  const orig = (origin || '').trim().toUpperCase();
  const dest = (destination || '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(orig) || isMetroCode(orig)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Origin must be a single 3-letter IATA airport code unless monitorRouteAlternatives is 1.'
    );
  }
  if (!/^[A-Z]{3}$/.test(dest) || isMetroCode(dest)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Destination must be a single 3-letter IATA airport code unless monitorRouteAlternatives is 1.'
    );
  }
}

export function convertFlight(id: number, input: ConvertFlightInput): Flight {
  const existing = flightDb.getById(id);
  if (!existing) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  const targetMode: ConvertTargetMode = input.targetMode || 'booked';

  if (existing.status === 'Past') {
    const modeLabel =
      targetMode === 'booked'
        ? 'Booked'
        : targetMode === 'flight_watch'
        ? 'Flight Watch'
        : 'Route Watch';
    throw new FlightServiceError(400, 'bad_request', `Past flights cannot be converted to ${modeLabel}.`);
  }

  const settings = settingsDb.get();
  const defaultCurrency = (settings.currency || 'USD').trim();

  // --- MODE 1: REVERT TO ROUTE WATCH ---
  if (targetMode === 'route_watch') {
    if (existing.status === 'Booked') {
      throw new FlightServiceError(
        400,
        'bad_request',
        'Booked flights cannot be reverted to a Route Watch.'
      );
    }

    const effectiveCurrency = input.currency || existing.currency;
    if (existing.isManual === 1 || isFlightPointsCurrency(effectiveCurrency, settings)) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'Manual and Points flights require a specific flight number and cannot be converted to a Route Watch.'
      );
    }

    const effectiveOrigin = (input.origin ? input.origin.trim().toUpperCase() : existing.origin) || '';
    const effectiveDestination =
      (input.destination ? input.destination.trim().toUpperCase() : existing.destination) || '';
    if (!effectiveOrigin || !effectiveDestination) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'Origin and destination are required for Route Watch.'
      );
    }

    const rawHistory = historyDb.getByFlightId(id);
    const projected = projectHistoryExcludingIgnored(rawHistory, existing.ignoredItineraries, {
      origin: effectiveOrigin,
      destination: effectiveDestination,
    });
    const latestSuccess = projected.find(
      (h) => h.status === 'Success' && typeof h.price === 'number' && h.price > 0
    );
    const nextCurrentPrice = latestSuccess ? latestSuccess.price : existing.currentPrice;
    const nextBaselinePrice = input.keepOriginalBaseline
      ? existing.baselinePrice
      : nextCurrentPrice > 0
      ? nextCurrentPrice
      : existing.baselinePrice;

    db.transaction(() => {
      flightDb.update(id, {
        searchMode: 'Route',
        status: 'Watching',
        wasBooked: 0,
        origin: effectiveOrigin,
        destination: effectiveDestination,
        airline: '',
        bookingAirline: null,
        flightNumber: null,
        legs: null,
        returnAirline: null,
        returnFlightNumber: null,
        returnLegs: null,
        departureTime: null,
        arrivalTime: null,
        arrivalDayOffset: null,
        returnDepartureTime: null,
        returnArrivalTime: null,
        returnArrivalDayOffset: null,
        monitorRouteAlternatives: 0,
        currentPrice: nextCurrentPrice,
        baselinePrice: nextBaselinePrice,
        includedAirlines:
          input.includedAirlines !== undefined ? input.includedAirlines : existing.includedAirlines,
        excludedAirlines:
          input.excludedAirlines !== undefined ? input.excludedAirlines : existing.excludedAirlines,
        maxStops: input.maxStops !== undefined ? input.maxStops : existing.maxStops,
        earliestDeparture:
          input.earliestDeparture !== undefined ? input.earliestDeparture : existing.earliestDeparture,
        latestDeparture:
          input.latestDeparture !== undefined ? input.latestDeparture : existing.latestDeparture,
        noRedeye: input.noRedeye !== undefined ? (input.noRedeye ? 1 : 0) : existing.noRedeye,
        maxLayoverMinutes:
          input.maxLayoverMinutes !== undefined ? input.maxLayoverMinutes : existing.maxLayoverMinutes,
        excludedConnectingAirports:
          input.excludedConnectingAirports !== undefined
            ? input.excludedConnectingAirports
            : existing.excludedConnectingAirports,
        maxTotalDurationMinutes:
          input.maxTotalDurationMinutes !== undefined
            ? input.maxTotalDurationMinutes
            : existing.maxTotalDurationMinutes,
      });

      const updated = flightDb.getById(id);
      if (updated) {
        const nextCheckAt = updated.isPaused === 1 ? null : calculateNextCheck(updated, settings);
        flightDb.updateNextCheckAt(id, nextCheckAt);
      }
    })();

    return flightDb.getById(id)!;
  }

  // Shared Flight/Leg normalization for 'flight_watch' and 'booked'
  const isRoundTrip = existing.tripType === 'round_trip' && Boolean(existing.returnDate);
  const normalizedLegs = Array.isArray(input.legs) && input.legs.length >= 2 ? input.legs : null;
  const serializedLegs = serializeFlightLegs(normalizedLegs);
  const normalizedReturnLegs =
    isRoundTrip && Array.isArray(input.returnLegs) && input.returnLegs.length >= 2
      ? input.returnLegs
      : null;
  const serializedReturnLegs = serializeFlightLegs(normalizedReturnLegs);
  const cleanReturnAirline = isRoundTrip
    ? normalizedReturnLegs
      ? normalizedReturnLegs[0].airline.trim().toUpperCase()
      : input.returnAirline
      ? input.returnAirline.trim().toUpperCase()
      : existing.returnAirline ?? null
    : null;
  const cleanReturnFlightNum = isRoundTrip
    ? normalizedReturnLegs
      ? normalizedReturnLegs[0].flightNumber.trim()
      : input.returnFlightNumber
      ? input.returnFlightNumber.trim()
      : existing.returnFlightNumber ?? null
    : null;
  const cleanAirline = normalizedLegs
    ? normalizedLegs[0].airline.trim().toUpperCase()
    : (input.airline || '').trim().toUpperCase();
  const cleanFlightNum = normalizedLegs
    ? normalizedLegs[0].flightNumber.trim()
    : input.flightNumber
    ? input.flightNumber.trim()
    : null;

  if (!normalizedLegs && (!isValidAirlineCode(cleanAirline) || !cleanFlightNum)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Valid 2-character IATA carrier code and numeric flight number are required.'
    );
  }

  const effectiveCurrency = input.currency || existing.currency;
  const isPoints = isFlightPointsCurrency(effectiveCurrency, settings);
  const effectiveIsManual: 0 | 1 = isPoints ? 1 : (existing.isManual ?? 0);
  const nextIsPaused: 0 | 1 = effectiveIsManual === 1 || existing.isPaused === 1 ? 1 : 0;
  const effectiveMonitorRouteAlt: 0 | 1 =
    effectiveIsManual === 1 || nextIsPaused === 1
      ? 0
      : input.monitorRouteAlternatives !== undefined
      ? input.monitorRouteAlternatives
        ? 1
        : 0
      : 1;

  const matchedItinerary = findMatchingLatestItinerary(
    existing.latestMetadata,
    cleanAirline,
    cleanFlightNum,
    normalizedLegs
  );

  // Preserve co-location scope (e.g. WAS) when monitorRouteAlternatives is active;
  // otherwise resolve to physical 3-letter airport codes.
  const effectiveOrigin =
    effectiveMonitorRouteAlt === 1
      ? (input.origin ? input.origin.trim().toUpperCase() : existing.origin) ||
        (normalizedLegs ? normalizedLegs[0].origin : matchedItinerary?.origin ?? null)
      : normalizedLegs
      ? normalizedLegs[0].origin
      : input.origin
      ? input.origin.trim().toUpperCase()
      : matchedItinerary?.origin || existing.origin;

  const effectiveDestination =
    effectiveMonitorRouteAlt === 1
      ? (input.destination ? input.destination.trim().toUpperCase() : existing.destination) ||
        (normalizedLegs
          ? normalizedLegs[normalizedLegs.length - 1].destination
          : matchedItinerary?.destination ?? null)
      : normalizedLegs
      ? normalizedLegs[normalizedLegs.length - 1].destination
      : input.destination
      ? input.destination.trim().toUpperCase()
      : matchedItinerary?.destination || existing.destination;

  assertSinglePhysicalAirportIfNoAlternatives(
    effectiveMonitorRouteAlt,
    effectiveOrigin,
    effectiveDestination
  );

  // Un-ignore any previously ignored flight rules that match the newly tracked flight or legs
  let cleanedIgnoredRules = removeIgnoredRule(existing.ignoredItineraries, {
    airline: cleanAirline,
    flightNumber: cleanFlightNum || '',
  });
  if (normalizedLegs) {
    for (const leg of normalizedLegs) {
      cleanedIgnoredRules = removeIgnoredRule(cleanedIgnoredRules, {
        airline: leg.airline,
        flightNumber: leg.flightNumber,
      });
    }
  }
  if (normalizedReturnLegs) {
    for (const leg of normalizedReturnLegs) {
      cleanedIgnoredRules = removeIgnoredRule(cleanedIgnoredRules, {
        airline: leg.airline,
        flightNumber: leg.flightNumber,
      });
    }
  } else if (cleanReturnAirline && cleanReturnFlightNum) {
    cleanedIgnoredRules = removeIgnoredRule(cleanedIgnoredRules, {
      airline: cleanReturnAirline,
      flightNumber: cleanReturnFlightNum,
    });
  }
  const serializedCleanedIgnored = JSON.stringify(cleanedIgnoredRules);

  // --- MODE 2: WATCH SPECIFIC FLIGHT (IN-PLACE NARROWING) ---
  if (targetMode === 'flight_watch') {
    if (existing.status === 'Booked') {
      throw new FlightServiceError(
        400,
        'bad_request',
        'Booked flights cannot be converted to a Watching Flight.'
      );
    }

    const resolvedObservedPrice =
      typeof input.observedPrice === 'number' && input.observedPrice > 0
        ? input.observedPrice
        : matchedItinerary?.price && matchedItinerary.price > 0
        ? matchedItinerary.price
        : existing.currentPrice;

    const nextBaselinePrice = input.keepOriginalBaseline
      ? existing.baselinePrice
      : resolvedObservedPrice > 0
      ? resolvedObservedPrice
      : existing.baselinePrice;

    const rawDepTime = matchedItinerary?.departureTime || matchedItinerary?.legs?.[0]?.departureTime;
    const rawArrTime =
      matchedItinerary?.arrivalTime ||
      matchedItinerary?.legs?.[matchedItinerary.legs.length - 1]?.arrivalTime;
    const matchedDepTime = normalizeScheduleTime(rawDepTime);
    const matchedArrTime = normalizeScheduleTime(rawArrTime);
    const matchedDayOffset = computeArrivalDayOffset(rawDepTime, rawArrTime, existing.departureDate);

    db.transaction(() => {
      flightDb.update(id, {
        searchMode: 'FlightNumber',
        departureFlexDays: 0,
        departureFlexDirection: 'both',
        status: 'Watching',
        wasBooked: 0,
        isPaused: nextIsPaused,
        isManual: effectiveIsManual,
        disableNotifications: effectiveIsManual === 1 ? 1 : existing.disableNotifications,
        airline: cleanAirline,
        bookingAirline: cleanAirline,
        flightNumber: cleanFlightNum,
        legs: serializedLegs,
        returnAirline: cleanReturnAirline,
        returnFlightNumber: cleanReturnFlightNum,
        returnLegs: serializedReturnLegs ?? (isRoundTrip ? existing.returnLegs ?? null : null),
        ignoredItineraries: serializedCleanedIgnored,
        origin: effectiveOrigin,
        destination: effectiveDestination,
        departureTime: matchedDepTime ?? existing.departureTime ?? null,
        arrivalTime: matchedArrTime ?? existing.arrivalTime ?? null,
        arrivalDayOffset: matchedDayOffset ?? existing.arrivalDayOffset ?? null,
        currentPrice: resolvedObservedPrice,
        baselinePrice: nextBaselinePrice,
        currency: effectiveCurrency,
        monitorRouteAlternatives: effectiveMonitorRouteAlt,
        includedAirlines:
          input.includedAirlines !== undefined ? input.includedAirlines : existing.includedAirlines,
        excludedAirlines:
          input.excludedAirlines !== undefined ? input.excludedAirlines : existing.excludedAirlines,
        maxStops: input.maxStops !== undefined ? input.maxStops : existing.maxStops,
        earliestDeparture:
          input.earliestDeparture !== undefined ? input.earliestDeparture : existing.earliestDeparture,
        latestDeparture:
          input.latestDeparture !== undefined ? input.latestDeparture : existing.latestDeparture,
        noRedeye: input.noRedeye !== undefined ? (input.noRedeye ? 1 : 0) : existing.noRedeye,
        maxLayoverMinutes:
          input.maxLayoverMinutes !== undefined ? input.maxLayoverMinutes : existing.maxLayoverMinutes,
        excludedConnectingAirports:
          input.excludedConnectingAirports !== undefined
            ? input.excludedConnectingAirports
            : existing.excludedConnectingAirports,
        maxTotalDurationMinutes:
          input.maxTotalDurationMinutes !== undefined
            ? input.maxTotalDurationMinutes
            : existing.maxTotalDurationMinutes,
      });

      const updated = flightDb.getById(id);
      if (updated) {
        const nextCheckAt =
          nextIsPaused === 1 || effectiveIsManual === 1
            ? null
            : calculateNextCheck(updated, settings);
        flightDb.updateNextCheckAt(id, nextCheckAt);
      }
    })();

    return flightDb.getById(id)!;
  }

  // --- MODE 3: CONVERT TO BOOKED ---
  const normalizedBooking = resolveServiceBookingAmounts({
    isPoints,
    passengers: existing.passengers ?? 1,
    inputScale: input.purchaseInputScale,
    totalPaid: input.totalPaid,
    purchasePrice: input.purchasePrice,
    nonFareExtrasAmount: input.nonFareExtrasAmount,
  });

  const todayStr = getTodayDateString(settings.timezone);
  const effectiveBookingDate =
    input.bookingDate && input.bookingDate.trim()
      ? input.bookingDate.trim()
      : existing.bookingDate || todayStr;

  if (effectiveBookingDate > todayStr) {
    throw new FlightServiceError(400, 'bad_request', 'Booking date cannot be in the future.');
  }

  const cleanPnr = input.pnr ? input.pnr.trim().toUpperCase() : null;
  const searchMode = cleanFlightNum || normalizedLegs ? 'FlightNumber' : existing.searchMode;

  const { taxesAmount, taxesCurrency } = normalizePointsTaxes({
    isPoints,
    isBooked: true,
    incomingAmount: input.taxesAmount,
    incomingCurrency: input.taxesCurrency,
    defaultCurrency,
  });

  const bookedPrice = normalizedBooking.perPersonBaseFare;
  const bookedNonFareExtras = normalizedBooking.perPersonExtras;

  db.transaction(() => {
    flightDb.update(id, {
      status: 'Booked',
      departureFlexDays: 0,
      departureFlexDirection: 'both',
      wasBooked: 1,
      isPaused: nextIsPaused,
      isManual: effectiveIsManual,
      disableNotifications: effectiveIsManual === 1 ? 1 : existing.disableNotifications,
      purchasePrice: bookedPrice,
      originalPurchasePrice: existing.originalPurchasePrice ?? bookedPrice,
      nonFareExtrasAmount: bookedNonFareExtras,
      ...(effectiveIsManual === 1 ? { currentPrice: bookedPrice } : {}),
      bookingDate: effectiveBookingDate,
      priceTrackingDirection: 'drop',
      airline: cleanAirline,
      bookingAirline: existing.bookingAirline || cleanAirline,
      flightNumber: cleanFlightNum,
      legs: serializedLegs,
      returnAirline: cleanReturnAirline,
      returnFlightNumber: cleanReturnFlightNum,
      returnLegs: serializedReturnLegs ?? (isRoundTrip ? existing.returnLegs ?? null : null),
      ignoredItineraries: serializedCleanedIgnored,
      pnr: cleanPnr,
      searchMode,
      currency: effectiveCurrency,
      taxesAmount,
      taxesCurrency,
      monitorRouteAlternatives: effectiveMonitorRouteAlt,
      origin: effectiveOrigin,
      destination: effectiveDestination,
      includedAirlines: input.includedAirlines !== undefined ? input.includedAirlines : existing.includedAirlines,
      excludedAirlines: input.excludedAirlines !== undefined ? input.excludedAirlines : existing.excludedAirlines,
      maxStops: input.maxStops !== undefined ? input.maxStops : existing.maxStops,
      earliestDeparture: input.earliestDeparture !== undefined ? input.earliestDeparture : existing.earliestDeparture,
      latestDeparture: input.latestDeparture !== undefined ? input.latestDeparture : existing.latestDeparture,
      noRedeye: input.noRedeye !== undefined ? (input.noRedeye ? 1 : 0) : existing.noRedeye,
      maxLayoverMinutes: input.maxLayoverMinutes !== undefined ? input.maxLayoverMinutes : existing.maxLayoverMinutes,
      excludedConnectingAirports:
        input.excludedConnectingAirports !== undefined
          ? input.excludedConnectingAirports
          : existing.excludedConnectingAirports,
      maxTotalDurationMinutes:
        input.maxTotalDurationMinutes !== undefined
          ? input.maxTotalDurationMinutes
          : existing.maxTotalDurationMinutes,
    });

    historyDb.insert(id, bookedPrice, 'Booked', {
      airline: cleanAirline,
      flightNumber: cleanFlightNum,
      metadata: JSON.stringify({
        milestone: isPoints ? 'Purchased Flight (Points)' : 'Purchased Flight',
        pnr: cleanPnr,
        legs: normalizedLegs || undefined,
        nonFareExtrasAmount: bookedNonFareExtras,
        taxesAmount,
        taxesCurrency,
      }),
      sourceUsed: 'Price Paid',
    });

    const updated = flightDb.getById(id);
    if (updated) {
      const nextCheckAt =
        nextIsPaused === 1 || effectiveIsManual === 1
          ? null
          : calculateNextCheck(updated, settings);
      flightDb.updateNextCheckAt(id, nextCheckAt);
    }
  })();

  return flightDb.getById(id)!;
}

export function convertFlightToBooked(
  id: number,
  input: Omit<ConvertFlightInput, 'targetMode'> & { purchasePrice: number }
): Flight {
  return convertFlight(id, { ...input, targetMode: 'booked' });
}