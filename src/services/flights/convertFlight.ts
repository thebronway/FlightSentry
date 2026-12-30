import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { isValidAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { getTodayDateString } from '@/utils/date';
import { expandFlexDateWindow, extractItineraryDepartureDate, normalizeDepartureFlexDays } from '@/utils/flexDates';
import { parseItineraryMetadata } from '@/utils/flightHelpers';
import { parseFlightLegs, serializeFlightLegs } from '@/utils/flightLegs';
import { findTrackedItinerary } from '@/utils/trackedItinerary';
import { projectHistoryExcludingIgnored, removeIgnoredRule } from '@/utils/ignoredItineraries';
import { calculateNextCheck } from '@/utils/queue';
import { computeArrivalDayOffset, normalizeScheduleTime } from '@/utils/scheduleTime';
import { applyReturnFlightAirports, getReturnAirportIssue, keepValidReturnAirports, ReturnAirportOverrides } from '@/utils/returnAirports';
import { Flight, TrackedFlightLeg, TripType } from '@/types';
import { PurchaseInputScale } from '@/utils/purchaseMath';
import { FlightServiceError } from './errors';
import { resolveServiceReturnAirports } from './returnAirports';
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
  returnOrigin?: string | null;
  returnDestination?: string | null;
  departureDate?: string | null;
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

function isPhysicalAirport(code?: string | null): boolean {
  const clean = (code || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(clean) && !isMetroCode(clean);
}

/** Return airports of the converted trip, taken from the chosen return flight when it is known. */
function resolveConvertedReturnAirports(
  route: { tripType: TripType; origin: string | null | undefined; destination: string | null | undefined },
  requested: { returnOrigin?: string | null; returnDestination?: string | null },
  flown: { origin?: string | null; destination?: string | null },
  options: { isManual: boolean; monitorsAlternatives: boolean }
): ReturnAirportOverrides {
  // Without alternatives the search is limited to the chosen flight's own airports
  const searched = options.monitorsAlternatives
    ? requested
    : {
        returnOrigin: flown.origin || requested.returnOrigin,
        returnDestination: flown.destination || requested.returnDestination,
      };
  const trip = { ...route, ...applyReturnFlightAirports({ ...route, ...searched }, flown) };
  const issue = getReturnAirportIssue(trip, { singleAirportOnly: !options.monitorsAlternatives });
  if (issue && !options.isManual && !options.monitorsAlternatives) {
    throw new FlightServiceError(400, 'bad_request', `${issue.message}.`);
  }
  return keepValidReturnAirports(trip);
}

function assertSinglePhysicalAirportIfNoAlternatives(
  monitorAlternatives: 0 | 1,
  origin?: string | null,
  destination?: string | null
): void {
  if (monitorAlternatives === 1) return;
  if (!isPhysicalAirport(origin)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Origin must be a single 3-letter IATA airport code unless monitorRouteAlternatives is 1.'
    );
  }
  if (!isPhysicalAirport(destination)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Destination must be a single 3-letter IATA airport code unless monitorRouteAlternatives is 1.'
    );
  }
}

/** The picked flight's date: one of a flexible watch's upcoming dates, otherwise the saved date. */
function resolveConvertedDepartureDate(existing: Flight, requested: string | null | undefined, today: string): string {
  if (!requested || requested === existing.departureDate) return existing.departureDate;
  const flexDays = normalizeDepartureFlexDays(existing.departureFlexDays, existing);
  const allowed = expandFlexDateWindow(existing.departureDate, flexDays, { direction: existing.departureFlexDirection });
  if (requested < today || !allowed.includes(requested)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      `Departure date ${requested} is not one of the upcoming dates this flight watches.`
    );
  }
  return requested;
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

    const returnAirports = resolveServiceReturnAirports({
      tripType: existing.tripType ?? 'one_way',
      origin: effectiveOrigin,
      destination: effectiveDestination,
      returnOrigin: input.returnOrigin,
      returnDestination: input.returnDestination,
      saved: existing,
      singleAirportOnly: false,
    });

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
        ...returnAirports,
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
  // Without new return details, an already tracked return flight (and its legs) is kept as it is
  const hasReturnInput = Boolean(normalizedReturnLegs || input.returnAirline || input.returnFlightNumber);
  const cleanReturnAirline = !isRoundTrip
    ? null
    : (normalizedReturnLegs?.[0].airline || input.returnAirline || existing.returnAirline || '').trim().toUpperCase() ||
      null;
  const cleanReturnFlightNum = !isRoundTrip
    ? null
    : (normalizedReturnLegs?.[0].flightNumber || input.returnFlightNumber || existing.returnFlightNumber || '').trim() ||
      null;
  const nextReturnLegs = !isRoundTrip
    ? null
    : hasReturnInput
    ? serializeFlightLegs(normalizedReturnLegs)
    : existing.returnLegs ?? null;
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

  if (isRoundTrip && (!isValidAirlineCode(cleanReturnAirline || '') || !cleanReturnFlightNum)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Return carrier and flight number (or returnLegs) are required to convert a round-trip flight.'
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

  const nextDepartureDate = resolveConvertedDepartureDate(
    existing,
    input.departureDate,
    getTodayDateString(settings.timezone)
  );
  const latestItineraries = parseItineraryMetadata(existing.latestMetadata);
  // The same flight number has a different fare on each date of a flexible watch
  const itinerariesOnDate =
    normalizeDepartureFlexDays(existing.departureFlexDays, existing) > 0
      ? latestItineraries.filter(
          (it) => extractItineraryDepartureDate(it, existing.departureDate) === nextDepartureDate
        )
      : latestItineraries;
  const matchedItinerary = findTrackedItinerary(itinerariesOnDate, {
    airline: cleanAirline,
    flightNumber: cleanFlightNum,
    legs: normalizedLegs,
    returnAirline: cleanReturnAirline,
    returnFlightNumber: cleanReturnFlightNum,
    returnLegs: nextReturnLegs,
  });

  // Preserve co-location scope (e.g. WAS) when monitorRouteAlternatives is active;
  // otherwise resolve to physical 3-letter airport codes.
  const effectiveOrigin =
    effectiveMonitorRouteAlt === 1
      ? (input.origin ? input.origin.trim().toUpperCase() : existing.origin) ||
        (normalizedLegs ? normalizedLegs[0].origin : matchedItinerary?.origin ?? null)
      : normalizedLegs
      ? normalizedLegs[0].origin
      : isPhysicalAirport(input.origin)
      ? input.origin!.trim().toUpperCase()
      : matchedItinerary?.origin || input.origin?.trim().toUpperCase() || existing.origin;

  const effectiveDestination =
    effectiveMonitorRouteAlt === 1
      ? (input.destination ? input.destination.trim().toUpperCase() : existing.destination) ||
        (normalizedLegs
          ? normalizedLegs[normalizedLegs.length - 1].destination
          : matchedItinerary?.destination ?? null)
      : normalizedLegs
      ? normalizedLegs[normalizedLegs.length - 1].destination
      : isPhysicalAirport(input.destination)
      ? input.destination!.trim().toUpperCase()
      : matchedItinerary?.destination || input.destination?.trim().toUpperCase() || existing.destination;

  assertSinglePhysicalAirportIfNoAlternatives(
    effectiveMonitorRouteAlt,
    effectiveOrigin,
    effectiveDestination
  );
  const firstReturnLeg = normalizedReturnLegs?.[0] ?? matchedItinerary?.returnLegs?.[0];
  const requestedIssue = getReturnAirportIssue({
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    origin: effectiveOrigin,
    destination: effectiveDestination,
    returnOrigin: input.returnOrigin,
    returnDestination: input.returnDestination,
  });
  if (requestedIssue) throw new FlightServiceError(400, 'bad_request', `${requestedIssue.message}.`);

  const returnAirports = resolveConvertedReturnAirports(
    {
      tripType: isRoundTrip ? 'round_trip' : 'one_way',
      origin: effectiveOrigin,
      destination: effectiveDestination,
    },
    {
      returnOrigin: input.returnOrigin !== undefined ? input.returnOrigin : existing.returnOrigin,
      returnDestination:
        input.returnDestination !== undefined ? input.returnDestination : existing.returnDestination,
    },
    {
      origin: firstReturnLeg?.origin || matchedItinerary?.returnOrigin,
      destination:
        normalizedReturnLegs?.[normalizedReturnLegs.length - 1].destination || matchedItinerary?.returnDestination,
    },
    { isManual: effectiveIsManual === 1, monitorsAlternatives: effectiveMonitorRouteAlt === 1 }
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
  const trackedReturnLegs = parseFlightLegs(nextReturnLegs);
  if (trackedReturnLegs.length >= 2) {
    for (const leg of trackedReturnLegs) {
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

  const rawReturnDep = matchedItinerary?.returnDepartureTime || matchedItinerary?.returnLegs?.[0]?.departureTime;
  const rawReturnArr =
    matchedItinerary?.returnArrivalTime ||
    matchedItinerary?.returnLegs?.[matchedItinerary.returnLegs.length - 1]?.arrivalTime;
  // Saved return times only stay valid while the same return flight is tracked
  const keepsReturnFlight =
    cleanReturnAirline === existing.returnAirline && cleanReturnFlightNum === existing.returnFlightNumber;
  const returnDetails = {
    returnAirline: cleanReturnAirline,
    returnFlightNumber: cleanReturnFlightNum,
    returnLegs: nextReturnLegs,
    ...returnAirports,
    returnDepartureTime:
      normalizeScheduleTime(rawReturnDep) ?? (keepsReturnFlight ? existing.returnDepartureTime ?? null : null),
    returnArrivalTime:
      normalizeScheduleTime(rawReturnArr) ?? (keepsReturnFlight ? existing.returnArrivalTime ?? null : null),
    returnArrivalDayOffset:
      computeArrivalDayOffset(rawReturnDep, rawReturnArr, existing.returnDate) ??
      (keepsReturnFlight ? existing.returnArrivalDayOffset ?? null : null),
  };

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
    const matchedDayOffset = computeArrivalDayOffset(rawDepTime, rawArrTime, nextDepartureDate);

    db.transaction(() => {
      flightDb.update(id, {
        searchMode: 'FlightNumber',
        departureDate: nextDepartureDate,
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
        ...returnDetails,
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
      departureDate: nextDepartureDate,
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
      ...returnDetails,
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
        ...(isRoundTrip
          ? {
              returnAirline: cleanReturnAirline,
              returnFlightNumber: cleanReturnFlightNum,
              returnLegs: nextReturnLegs ? parseFlightLegs(nextReturnLegs) : undefined,
            }
          : {}),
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