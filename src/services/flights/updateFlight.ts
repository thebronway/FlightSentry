import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { isValidAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { getTodayDateString } from '@/utils/date';
import { normalizeDepartureFlexDays, normalizeDepartureFlexDirection, projectHistoryForFlexDate } from '@/utils/flexDates';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { isPointsCurrency } from '@/utils/format';
import { calculateNextCheck } from '@/utils/queue';
import { Flight, FlightStatus, TrackedFlightLeg } from '@/types';
import { PurchaseInputScale } from '@/utils/purchaseMath';
import { FlightServiceError } from './errors';
import { resolveServiceReturnAirports } from './returnAirports';
import { isFlightPointsCurrency, normalizePointsTaxes, resolveServiceBookingAmounts } from './helpers';

export interface UpdateFlightPatch
  extends Partial<
    Omit<
      Flight,
      | 'id'
      | 'legs'
      | 'returnLegs'
      | 'airline'
      | 'baselinePrice'
      | 'estimateStandardWithBag'
      | 'disableNotifications'
      | 'isPaused'
      | 'noRedeye'
      | 'monitorRouteAlternatives'
      | 'isManual'
      | 'createdAt'
      | 'updatedAt'
    >
  > {
  airline?: string | null;
  baselinePrice?: number | null;
  totalPaid?: number | null;
  purchaseInputScale?: PurchaseInputScale;
  legs?: TrackedFlightLeg[] | null;
  returnLegs?: TrackedFlightLeg[] | null;
  estimateStandardWithBag?: number;
  disableNotifications?: number;
  isPaused?: number;
  noRedeye?: number;
  monitorRouteAlternatives?: number;
  isManual?: number;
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
  const normalizedPatchReturnLegs =
    patch.returnLegs !== undefined
      ? (Array.isArray(patch.returnLegs) && patch.returnLegs.length >= 2 ? patch.returnLegs : null)
      : undefined;
  const serializedPatchReturnLegs =
    normalizedPatchReturnLegs !== undefined ? serializeFlightLegs(normalizedPatchReturnLegs) : undefined;

  const effectiveTripType = patch.tripType ?? existing.tripType ?? 'one_way';
  const effectiveDepartureDate = patch.departureDate ?? existing.departureDate;
  const effectiveReturnDate =
    effectiveTripType === 'round_trip'
      ? (patch.returnDate !== undefined ? patch.returnDate : existing.returnDate) || null
      : null;

  if (
    effectiveTripType === 'round_trip' &&
    (!effectiveReturnDate || effectiveReturnDate < effectiveDepartureDate)
  ) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Return date is required and must be on or after departure date for round-trip flights.'
    );
  }

  const effectiveSearchMode = patch.searchMode ?? existing.searchMode;
  const effectiveDepartureFlexDays = normalizeDepartureFlexDays(
    patch.departureFlexDays !== undefined
      ? patch.departureFlexDays
      : existing.departureFlexDays ?? 0,
    {
      tripType: effectiveTripType,
      searchMode: effectiveSearchMode,
    }
  );
  const effectiveDepartureFlexDirection =
    effectiveDepartureFlexDays > 0
      ? normalizeDepartureFlexDirection(
          patch.departureFlexDirection !== undefined
            ? patch.departureFlexDirection
            : existing.departureFlexDirection
        )
      : 'both';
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

  const returnAirports = resolveServiceReturnAirports({
    tripType: effectiveTripType,
    origin: effectiveOrigin,
    destination: effectiveDestination,
    returnOrigin: patch.returnOrigin,
    returnDestination: patch.returnDestination,
    returnLegs: normalizedPatchReturnLegs,
    saved: existing,
    singleAirportOnly: effectiveSearchMode === 'FlightNumber' && effectiveMonitorRouteAlt !== 1,
  });

  const effectiveCurrency = patch.currency !== undefined ? patch.currency : existing.currency;
  const isPointsFlight = isFlightPointsCurrency(effectiveCurrency, settings);
  const effectiveIsManual: 0 | 1 = isPointsFlight
    ? 1
    : patch.isManual !== undefined
    ? (patch.isManual ? 1 : 0)
    : existing.isManual;

  if (mode === 'patch' && effectiveIsManual === 1 && patch.isPaused === 0) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Automated tracking cannot be enabled or resumed for Manual or Points flights.'
    );
  }

  const effectivePassengers =
    patch.passengers !== undefined ? patch.passengers : existing.passengers ?? 1;
  const hasIncomingPaid = Boolean(
    (patch.totalPaid !== undefined && patch.totalPaid !== null && patch.totalPaid > 0) ||
      (patch.purchasePrice !== undefined && patch.purchasePrice !== null && patch.purchasePrice > 0)
  );
  const normalizedBooking = hasIncomingPaid
    ? resolveServiceBookingAmounts({
        isPoints: isPointsFlight,
        passengers: effectivePassengers,
        inputScale: patch.purchaseInputScale,
        totalPaid: patch.totalPaid,
        purchasePrice: patch.purchasePrice,
        nonFareExtrasAmount:
          patch.nonFareExtrasAmount !== undefined
            ? patch.nonFareExtrasAmount
            : existing.nonFareExtrasAmount,
      })
    : null;

  const newPurchasePrice = normalizedBooking
    ? normalizedBooking.perPersonBaseFare
    : patch.purchasePrice !== undefined
    ? patch.purchasePrice
    : existing.purchasePrice;
  const isBooked = Boolean((newPurchasePrice && newPurchasePrice > 0) || patch.pnr || existing.pnr);
  const nextNonFareExtrasAmount =
    isPointsFlight || !isBooked
      ? null
      : normalizedBooking
      ? normalizedBooking.perPersonExtras
      : patch.nonFareExtrasAmount !== undefined
      ? patch.nonFareExtrasAmount && patch.nonFareExtrasAmount > 0
        ? patch.nonFareExtrasAmount
        : null
      : existing.nonFareExtrasAmount ?? null;

  const { taxesAmount, taxesCurrency } = normalizePointsTaxes({
    isPoints: isPointsFlight,
    isBooked: true,
    incomingAmount: patch.taxesAmount,
    incomingCurrency: patch.taxesCurrency,
    existingAmount: existing.taxesAmount,
    existingCurrency: existing.taxesCurrency,
    defaultCurrency,
  });

  const nextStatus: FlightStatus = patch.status ?? existing.status;
  const nextWasBooked: 0 | 1 =
    nextStatus === 'Booked'
      ? 1
      : nextStatus === 'Watching'
      ? 0
      : existing.wasBooked ?? 0;
  const nextIsPaused: 0 | 1 =
    isPointsFlight || effectiveIsManual === 1
      ? 1
      : patch.isPaused !== undefined
      ? (patch.isPaused ? 1 : 0)
      : existing.isPaused;
  const nextCheckAt: string | null =
    nextStatus === 'Past' || nextIsPaused === 1 || effectiveIsManual === 1
      ? null
      : existing.nextCheckAt ?? calculateNextCheck({ ...existing, ...patch, status: nextStatus, isPaused: 0, isManual: 0 } as Flight, settings);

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
          nonFareExtrasAmount: nextNonFareExtrasAmount,
        }),
        sourceUsed: 'Price Paid',
      });
      flightDb.updatePrice(id, newPurchasePrice);
    }

    const { totalPaid: _ignoredTotalPaid, purchaseInputScale: _ignoredScale, ...writablePatch } =
      patch;

    // When pinning a flexible multi-date watch to a specific date (flex -> 0), recalculate
    // currentPrice and the starting price immediately from stored history for that date if available.
    let pinnedCurrentPrice: number | undefined;
    let pinnedBaselinePrice: number | undefined;
    if (
      (existing.departureFlexDays ?? 0) > 0 &&
      effectiveDepartureFlexDays === 0 &&
      effectiveSearchMode === 'Route'
    ) {
      const rawHistory = historyDb.getByFlightId(id);
      const dateHistory = projectHistoryForFlexDate(
        rawHistory,
        effectiveDepartureDate,
        existing.ignoredItineraries,
        existing.departureDate,
        patch.maxStops !== undefined ? patch.maxStops : existing.maxStops
      );
      // Newest first, and only successful checks with a fare for the pinned date
      if (dateHistory.length > 0) {
        pinnedCurrentPrice = dateHistory[0].price;
        pinnedBaselinePrice = dateHistory[dateHistory.length - 1].price;
      }
    }

    const normalizedPnr =
      patch.pnr !== undefined
        ? patch.pnr
          ? patch.pnr.trim().toUpperCase()
          : null
        : existing.pnr ?? null;
    const rawOperatingPnr =
      patch.operatingPnr !== undefined
        ? patch.operatingPnr
          ? patch.operatingPnr.trim().toUpperCase()
          : null
        : existing.operatingPnr ?? null;
    const normalizedOperatingPnr =
      rawOperatingPnr && rawOperatingPnr !== normalizedPnr ? rawOperatingPnr : null;

    flightDb.update(id, {
      ...writablePatch,
      pnr: normalizedPnr,
      operatingPnr: normalizedOperatingPnr,
      ...(pinnedCurrentPrice !== undefined ? { currentPrice: pinnedCurrentPrice } : {}),
      departureFlexDays: effectiveDepartureFlexDays,
      departureFlexDirection: effectiveDepartureFlexDirection,
      baselinePrice:
        mode === 'patch' && patch.baselinePrice
          ? patch.baselinePrice
          : pinnedBaselinePrice ?? resolvedBaseline,
      purchasePrice: newPurchasePrice,
      nonFareExtrasAmount: nextNonFareExtrasAmount,
      origin: effectiveOrigin ?? null,
      destination: effectiveDestination ?? null,
      airline: effectiveAirline ?? '',
      bookingAirline:
        patch.bookingAirline !== undefined
          ? (patch.bookingAirline || effectiveAirline || existing.airline || null)
          : (existing.bookingAirline || effectiveAirline || existing.airline || null),
      tripType: effectiveTripType,
      returnDate: effectiveReturnDate,
      returnDepartureTime:
        effectiveTripType === 'round_trip'
          ? patch.returnDepartureTime !== undefined
            ? patch.returnDepartureTime
            : existing.returnDepartureTime ?? null
          : null,
      returnArrivalTime:
        effectiveTripType === 'round_trip'
          ? patch.returnArrivalTime !== undefined
            ? patch.returnArrivalTime
            : existing.returnArrivalTime ?? null
          : null,
      returnArrivalDayOffset:
        effectiveTripType === 'round_trip'
          ? patch.returnArrivalDayOffset !== undefined
            ? patch.returnArrivalDayOffset
            : existing.returnArrivalDayOffset ?? null
          : null,
      flightNumber: effectiveFlightNumber ?? null,
      legs: serializedPatchLegs !== undefined ? serializedPatchLegs : (existing.legs ?? null),
      returnAirline:
        effectiveTripType === 'round_trip'
          ? normalizedPatchReturnLegs
            ? normalizedPatchReturnLegs[0].airline
            : patch.returnAirline !== undefined
            ? patch.returnAirline
            : existing.returnAirline ?? null
          : null,
      returnFlightNumber:
        effectiveTripType === 'round_trip'
          ? normalizedPatchReturnLegs
            ? normalizedPatchReturnLegs[0].flightNumber
            : patch.returnFlightNumber !== undefined
            ? patch.returnFlightNumber
            : existing.returnFlightNumber ?? null
          : null,
      returnLegs:
        effectiveTripType === 'round_trip'
          ? serializedPatchReturnLegs !== undefined
            ? serializedPatchReturnLegs
            : existing.returnLegs ?? null
          : null,
      ...returnAirports,
      currency: effectiveCurrency ?? null,
      taxesAmount,
      taxesCurrency,
      isManual: effectiveIsManual,
      status: nextStatus,
      wasBooked: nextWasBooked,
      isPaused: nextIsPaused,
      nextCheckAt,
      estimateStandardWithBag:
        patch.estimateStandardWithBag !== undefined
          ? (patch.estimateStandardWithBag ? 1 : 0)
          : (existing.estimateStandardWithBag ?? 1),
      disableNotifications:
        patch.disableNotifications !== undefined
          ? (patch.disableNotifications ? 1 : 0)
          : existing.disableNotifications,
      noRedeye:
        patch.noRedeye !== undefined ? (patch.noRedeye ? 1 : 0) : existing.noRedeye,
      monitorRouteAlternatives:
        effectiveIsManual === 1 || nextIsPaused === 1 ? 0 : (effectiveMonitorRouteAlt ? 1 : 0),
      priceTrackingDirection: patch.priceTrackingDirection ?? existing.priceTrackingDirection ?? (isBooked ? 'drop' : 'drop'),
    });
  })();

  return flightDb.getById(id)!;
}

export function updateFlightStatus(
  id: number,
  params: { status?: FlightStatus; isPaused?: 0 | 1 }
): { status: FlightStatus; isPaused: 0 | 1 } {
  const flight = flightDb.getById(id);
  if (!flight) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  const isManualOrPoints = flight.isManual === 1 || isPointsCurrency(flight.currency);
  if (isManualOrPoints && params.isPaused === 0) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Automated tracking cannot be resumed for Manual or Points flights. Edit the flight to switch back to automated Cash tracking.'
    );
  }

  const nextStatus: FlightStatus = params.status ?? flight.status;
  const nextIsPaused: 0 | 1 =
    params.isPaused !== undefined ? params.isPaused : flight.isPaused;

  if (params.status !== undefined) {
    flightDb.updateStatus(id, nextStatus);
  }

  if (params.isPaused !== undefined && nextStatus !== 'Past') {
    const settings = settingsDb.get();
    const nextCheckAt =
      nextIsPaused === 1 || isManualOrPoints
        ? null
        : calculateNextCheck({ ...flight, status: nextStatus, isPaused: 0 }, settings);
    flightDb.updatePaused(id, nextIsPaused, nextCheckAt);
  }

  return { status: nextStatus, isPaused: nextIsPaused };
}