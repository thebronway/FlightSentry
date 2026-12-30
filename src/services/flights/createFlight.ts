import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { executeSearchStrategy, RETURN_AIRPORTS_NEED_MAIN_SOURCE } from '@/services/providers/datasource';
import { checkAndResetQuota } from '@/services/quota';
import { getDataSourceStatus } from '@/utils/dataSourceStatus';
import { calculateNextCheck } from '@/utils/queue';
import { getTodayDateString } from '@/utils/date';
import { normalizeDepartureFlexDays, normalizeDepartureFlexDirection } from '@/utils/flexDates';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { normalizeDegradedFilters, serializeDegradedFilters } from '@/utils/degradedFilters';
import { isLimitedListMiss, NO_MATCHING_TRIPS_LISTED, serializeSearchWarnings } from '@/utils/searchWarnings';
import { normalizeScraperEngine } from '@/utils/scraperEngine';
import { DegradedFilterType, Flight, FlightStatus, ScraperEngine, TrackedFlightLeg } from '@/types';
import { PurchaseInputScale } from '@/utils/purchaseMath';
import { FlightServiceError } from './errors';
import { resolveServiceReturnAirports } from './returnAirports';
import { isFlightPointsCurrency, normalizePointsTaxes, resolveServiceBookingAmounts } from './helpers';

export interface CreateFlightInput {
  searchMode: 'Route' | 'FlightNumber';
  tripType?: 'one_way' | 'round_trip';
  origin?: string | null;
  destination?: string | null;
  departureDate: string;
  departureFlexDays?: number;
  departureFlexDirection?: 'both' | 'before' | 'after';
  departureTime?: string | null;
  arrivalTime?: string | null;
  arrivalDayOffset?: number | null;
  returnDate?: string | null;
  returnDepartureTime?: string | null;
  returnArrivalTime?: string | null;
  returnArrivalDayOffset?: number | null;
  airline?: string | null;
  bookingAirline?: string | null;
  flightNumber?: string | null;
  legs?: TrackedFlightLeg[] | null;
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: TrackedFlightLeg[] | null;
  returnOrigin?: string | null;
  returnDestination?: string | null;
  ignoredItineraries?: string | null;
  includedAirlines?: string | null;
  excludedAirlines?: string | null;
  pnr?: string | null;
  operatingPnr?: string | null;
  fareTier: 'Basic Economy' | 'Standard';
  cabinClass: 'economy' | 'premium_economy' | 'business' | 'first';
  passengers?: number;
  carryOnBags?: number;
  checkedBags?: number;
  estimateStandardWithBag?: number;
  baselinePrice?: number | null;
  purchasePrice?: number | null;
  totalPaid?: number | null;
  purchaseInputScale?: PurchaseInputScale;
  originalPurchasePrice?: number | null;
  nonFareExtrasAmount?: number | null;
  targetPrice?: number | null;
  minDropDollar?: number | null;
  minDropPercent?: number | null;
  notes?: string | null;
  scheduleOverride?: string | null;
  disableNotifications?: number;
  earliestDeparture?: string | null;
  latestDeparture?: string | null;
  noRedeye?: number;
  priceTrackingDirection?: 'drop' | 'increase' | 'both';
  minIncreaseDollar?: number | null;
  minIncreasePercent?: number | null;
  maxStops?: number | null;
  currency?: string | null;
  taxesAmount?: number | null;
  taxesCurrency?: string | null;
  monitorRouteAlternatives?: number;
  bookingDate?: string | null;
  isManual?: number;
  isPaused?: number;
  maxLayoverMinutes?: number | null;
  excludedConnectingAirports?: string | null;
  maxTotalDurationMinutes?: number | null;
  status?: FlightStatus;
  runInitialCheck?: boolean;
  searchToken?: string | null;
}

export interface CreateFlightResult {
  flight: Flight;
  initialCheckExecuted: boolean;
  providerUsed: string | null;
  scraperEngine?: ScraperEngine | null;
  degradedFilters: DegradedFilterType[];
  standardFareEstimated?: boolean;
}

export async function createFlight(input: CreateFlightInput): Promise<CreateFlightResult> {
  const runInitialCheck = input.runInitialCheck !== false;
  const isRoundTrip = input.tripType === 'round_trip';
  const effectiveTripType: 'one_way' | 'round_trip' = isRoundTrip ? 'round_trip' : 'one_way';
  const effectiveDepartureFlexDays = normalizeDepartureFlexDays(input.departureFlexDays, {
    tripType: effectiveTripType,
    searchMode: input.searchMode,
  });
  const effectiveDepartureFlexDirection =
    effectiveDepartureFlexDays > 0
      ? normalizeDepartureFlexDirection(input.departureFlexDirection)
      : 'both';
  const effectiveReturnDate = isRoundTrip && input.returnDate ? input.returnDate.trim() : null;
  if (isRoundTrip && (!effectiveReturnDate || effectiveReturnDate < input.departureDate)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Return date is required and must be on or after departure date for round-trip flights.'
    );
  }

  const normalizedLegs = Array.isArray(input.legs) && input.legs.length >= 2 ? input.legs : null;
  const serializedLegs = serializeFlightLegs(normalizedLegs);
  const normalizedReturnLegs =
    isRoundTrip && Array.isArray(input.returnLegs) && input.returnLegs.length >= 2
      ? input.returnLegs
      : null;
  const serializedReturnLegs = serializeFlightLegs(normalizedReturnLegs);
  const effectiveOrigin = normalizedLegs ? normalizedLegs[0].origin : input.origin;
  const effectiveDestination = normalizedLegs ? normalizedLegs[normalizedLegs.length - 1].destination : input.destination;
  const effectiveAirline = normalizedLegs ? normalizedLegs[0].airline : input.airline;
  const effectiveFlightNumber = normalizedLegs ? normalizedLegs[0].flightNumber : input.flightNumber;
  const effectiveReturnAirline = isRoundTrip
    ? normalizedReturnLegs
      ? normalizedReturnLegs[0].airline
      : input.returnAirline || null
    : null;
  const effectiveReturnFlightNumber = isRoundTrip
    ? normalizedReturnLegs
      ? normalizedReturnLegs[0].flightNumber
      : input.returnFlightNumber || null
    : null;
  const returnAirports = resolveServiceReturnAirports({
    tripType: effectiveTripType,
    origin: effectiveOrigin,
    destination: effectiveDestination,
    returnOrigin: input.returnOrigin,
    returnDestination: input.returnDestination,
    returnLegs: normalizedReturnLegs,
    singleAirportOnly: input.searchMode === 'FlightNumber' && input.monitorRouteAlternatives !== 1,
  });
  const effectiveBookingAirline = normalizedLegs
    ? (input.bookingAirline || normalizedLegs[0].bookingAirline || effectiveAirline || null)
    : (input.bookingAirline || effectiveAirline || null);

  const passengers =
    typeof input.passengers === 'number' && Number.isInteger(input.passengers)
      ? Math.min(9, Math.max(1, input.passengers))
      : 1;
  const carryOnBags =
    typeof input.carryOnBags === 'number' && Number.isInteger(input.carryOnBags)
      ? Math.min(1, Math.max(0, input.carryOnBags))
      : 0;
  const checkedBags =
    typeof input.checkedBags === 'number' && Number.isInteger(input.checkedBags)
      ? Math.min(2, Math.max(0, input.checkedBags))
      : 0;
  const estimateStandardWithBag: 0 | 1 =
    input.estimateStandardWithBag !== undefined
      ? input.estimateStandardWithBag
        ? 1
        : 0
      : 1;

  let settings = settingsDb.get();
  const defaultCurrency = (settings.currency || 'USD').trim();
  const todayStr = getTodayDateString(settings.timezone);
  if (input.departureDate < todayStr) {
    throw new FlightServiceError(400, 'bad_request', 'Departure date cannot be in the past.');
  }

  const isPointsFlight = isFlightPointsCurrency(input.currency, settings);
  const hasPaidInput = Boolean(
    (input.purchasePrice && input.purchasePrice > 0) || (input.totalPaid && input.totalPaid > 0)
  );
  const normalizedBooking = hasPaidInput
    ? resolveServiceBookingAmounts({
        isPoints: isPointsFlight,
        passengers,
        inputScale: input.purchaseInputScale,
        totalPaid: input.totalPaid,
        purchasePrice: input.purchasePrice,
        nonFareExtrasAmount: input.nonFareExtrasAmount,
      })
    : null;
  const resolvedPurchasePrice = normalizedBooking?.perPersonBaseFare ?? null;
  const resolvedNonFareExtras = normalizedBooking?.perPersonExtras ?? null;

  let baselinePrice = input.baselinePrice ?? null;
  if ((!baselinePrice || baselinePrice <= 0) && resolvedPurchasePrice && resolvedPurchasePrice > 0) {
    baselinePrice = resolvedPurchasePrice;
  }

  const cleanPnr = input.pnr ? input.pnr.trim().toUpperCase() : null;
  const rawOperatingPnr = input.operatingPnr ? input.operatingPnr.trim().toUpperCase() : null;
  const cleanOperatingPnr =
    rawOperatingPnr && rawOperatingPnr !== cleanPnr ? rawOperatingPnr : null;

  const isBooked = Boolean((resolvedPurchasePrice && resolvedPurchasePrice > 0) || cleanPnr);
  const initialStatus: FlightStatus =
    input.status === 'Booked'
      ? 'Booked'
      : input.status === 'Watching'
      ? 'Watching'
      : isBooked
      ? 'Booked'
      : 'Watching';
  const initialIsPaused: 0 | 1 = input.isPaused === 1 ? 1 : 0;

  // 1. Manual or Points flights bypass automated searches
  if (isPointsFlight || input.isManual === 1) {
    if (input.searchMode === 'Route' || !effectiveAirline || !effectiveFlightNumber) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'Manual and Points tracking require a specific flight (Carrier and Flight Number). Add additional route flights in Price History.'
      );
    }

    if (!isBooked && (!baselinePrice || baselinePrice <= 0)) {
      throw new FlightServiceError(
        400,
        'bad_request',
        isPointsFlight
          ? 'Starting points rate must be greater than 0 when watching a points/miles flight.'
          : 'Initial baseline fare must be greater than 0 when watching a manual flight.'
      );
    }

    const initialAmount = isBooked ? (resolvedPurchasePrice || 0) : (baselinePrice || 0);
    const { taxesAmount, taxesCurrency } = normalizePointsTaxes({
      isPoints: isPointsFlight,
      isBooked,
      incomingAmount: input.taxesAmount,
      incomingCurrency: input.taxesCurrency,
      defaultCurrency,
    });

    const newFlightId = db.transaction(() => {
      const id = flightDb.create({
        ...input,
        tripType: effectiveTripType,
        departureFlexDays: 0,
        departureFlexDirection: 'both',
        returnDate: effectiveReturnDate,
        origin: effectiveOrigin,
        destination: effectiveDestination,
        airline: effectiveAirline,
        bookingAirline: effectiveBookingAirline,
        flightNumber: effectiveFlightNumber,
        legs: serializedLegs,
        returnAirline: effectiveReturnAirline,
        returnFlightNumber: effectiveReturnFlightNumber,
        returnLegs: serializedReturnLegs,
        ...returnAirports,
        pnr: cleanPnr,
        operatingPnr: cleanOperatingPnr,
        cabinClass: input.cabinClass,
        fareTier: input.fareTier,
        passengers,
        carryOnBags,
        checkedBags,
        estimateStandardWithBag,
        baselinePrice: initialAmount,
        purchasePrice: resolvedPurchasePrice,
        nonFareExtrasAmount: isBooked ? resolvedNonFareExtras : null,
        minDropDollar: input.minDropDollar ?? null,
        minDropPercent: input.minDropPercent ?? null,
        maxStops: input.maxStops ?? null,
        currentPrice: initialAmount,
        currency: input.currency,
        taxesAmount,
        taxesCurrency,
        disableNotifications: input.disableNotifications ? 1 : 0,
        noRedeye: input.noRedeye ? 1 : 0,
        priceTrackingDirection: input.priceTrackingDirection || 'drop',
        status: initialStatus,
        isPaused: 1,
        isManual: 1,
        monitorRouteAlternatives: 0,
        nextCheckAt: null,
      });

      if (isBooked && resolvedPurchasePrice && resolvedPurchasePrice > 0) {
        historyDb.insert(id, resolvedPurchasePrice, 'Booked', {
          airline: effectiveAirline || null,
          flightNumber: effectiveFlightNumber || null,
          metadata: JSON.stringify({
            milestone: isPointsFlight ? 'Purchased Flight (Points)' : 'Purchased Flight (Manual)',
            pnr: input.pnr || null,
            nonFareExtrasAmount: resolvedNonFareExtras,
            taxesAmount,
            taxesCurrency,
          }),
          sourceUsed: 'Price Paid',
        });
      } else {
        historyDb.insert(id, initialAmount, 'Success', {
          airline: effectiveAirline || null,
          flightNumber: effectiveFlightNumber || null,
          metadata: JSON.stringify({
            milestone: isPointsFlight ? 'Initial Baseline (Points)' : 'Initial Baseline (Manual)',
          }),
          sourceUsed: 'manual',
        });
      }

      return id;
    })();

    return {
      flight: flightDb.getById(newFlightId)!,
      initialCheckExecuted: false,
      providerUsed: null,
      degradedFilters: [],
    };
  }

  // 2. Automated flight without immediate live check
  if (!runInitialCheck) {
    if (!baselinePrice || baselinePrice <= 0) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'baselinePrice or purchasePrice is required when runInitialCheck is false.'
      );
    }

    const isRouteMode = input.searchMode === 'Route';
    const finalAirline = effectiveAirline || '';
    const finalBookingAirline = effectiveBookingAirline || finalAirline || null;
    const finalFlightNumber = isRouteMode ? null : (effectiveFlightNumber || null);
    const resolvedBaseline = baselinePrice;

    const newFlightId = db.transaction(() => {
      const id = flightDb.create({
        ...input,
        tripType: effectiveTripType,
        departureFlexDays: effectiveDepartureFlexDays,
        departureFlexDirection: effectiveDepartureFlexDirection,
        returnDate: effectiveReturnDate,
        origin: effectiveOrigin,
        destination: effectiveDestination,
        airline: finalAirline,
        bookingAirline: finalBookingAirline,
        flightNumber: finalFlightNumber,
        legs: serializedLegs,
        returnAirline: isRouteMode ? null : effectiveReturnAirline,
        returnFlightNumber: isRouteMode ? null : effectiveReturnFlightNumber,
        returnLegs: isRouteMode ? null : serializedReturnLegs,
        ...returnAirports,
        pnr: cleanPnr,
        operatingPnr: cleanOperatingPnr,
        cabinClass: input.cabinClass,
        fareTier: input.fareTier,
        passengers,
        carryOnBags,
        checkedBags,
        estimateStandardWithBag,
        baselinePrice: resolvedBaseline,
        purchasePrice: resolvedPurchasePrice,
        nonFareExtrasAmount: isBooked ? resolvedNonFareExtras : null,
        minDropDollar: input.minDropDollar ?? null,
        minDropPercent: input.minDropPercent ?? null,
        maxStops: input.maxStops ?? null,
        taxesAmount: null,
        taxesCurrency: null,
        disableNotifications: input.disableNotifications ? 1 : 0,
        noRedeye: input.noRedeye ? 1 : 0,
        priceTrackingDirection: input.priceTrackingDirection || 'drop',
        monitorRouteAlternatives: initialIsPaused === 1 ? 0 : (input.monitorRouteAlternatives ? 1 : 0),
        maxLayoverMinutes: input.maxLayoverMinutes ?? null,
        excludedConnectingAirports: input.excludedConnectingAirports ?? null,
        maxTotalDurationMinutes: input.maxTotalDurationMinutes ?? null,
        currentPrice: resolvedBaseline,
        status: initialStatus,
        isPaused: initialIsPaused,
        isManual: 0,
        nextCheckAt: initialIsPaused === 1 ? null : new Date().toISOString(),
      });

      if (isBooked && resolvedPurchasePrice && resolvedPurchasePrice > 0) {
        historyDb.insert(id, resolvedPurchasePrice, 'Booked', {
          airline: finalAirline || null,
          flightNumber: finalFlightNumber,
          metadata: JSON.stringify({
            milestone: 'Purchased Flight',
            pnr: input.pnr || null,
            nonFareExtrasAmount: resolvedNonFareExtras,
          }),
          sourceUsed: 'Price Paid',
        });
      }

      return id;
    })();

    return {
      flight: flightDb.getById(newFlightId)!,
      initialCheckExecuted: false,
      providerUsed: null,
      degradedFilters: [],
    };
  }

  // 3. Automated flight with immediate live price discovery
  settings = checkAndResetQuota(settings);
  const dsStatus = getDataSourceStatus(settings);
  if (!dsStatus.available) {
    throw new FlightServiceError(
      400,
      'bad_request',
      dsStatus.reason || 'No active data sources available. Enable Manual Mode or configure an active data source in Settings.'
    );
  }

  let initialAirline = effectiveAirline || null;
  let initialFlightNumber = effectiveFlightNumber || null;
  let initialDepartureTime: string | null = input.departureTime || null;
  let initialArrivalTime: string | null = input.arrivalTime || null;
  let initialArrivalDayOffset: number | null = input.arrivalDayOffset ?? null;
  let initialReturnDepartureTime: string | null = isRoundTrip ? (input.returnDepartureTime || null) : null;
  let initialReturnArrivalTime: string | null = isRoundTrip ? (input.returnArrivalTime || null) : null;
  let initialReturnArrivalDayOffset: number | null = isRoundTrip ? (input.returnArrivalDayOffset ?? null) : null;
  let initialMetadata: string | null = null;
  let initialDegradedFilters: DegradedFilterType[] = [];
  let initialStandardFareEstimated = false;
  let initialSearchWarnings: string | null = null;
  let initialSourceUsed: string | null = null;
  let initialScraperEngine: ScraperEngine | null = null;
  let liveSearchResultPrice: number | null = null;

  const probeFlight: Flight = {
    id: 0,
    searchMode: input.searchMode,
    tripType: effectiveTripType,
    origin: effectiveOrigin,
    destination: effectiveDestination,
    departureDate: input.departureDate,
    departureFlexDays: effectiveDepartureFlexDays,
    departureFlexDirection: effectiveDepartureFlexDirection,
    returnDate: effectiveReturnDate,
    airline: effectiveAirline || '',
    flightNumber: effectiveFlightNumber || null,
    legs: serializedLegs,
    returnAirline: effectiveReturnAirline,
    returnFlightNumber: effectiveReturnFlightNumber,
    returnLegs: serializedReturnLegs,
    ...returnAirports,
    includedAirlines: input.includedAirlines || null,
    excludedAirlines: input.excludedAirlines || null,
    fareTier: input.fareTier,
    cabinClass: input.cabinClass,
    passengers,
    carryOnBags,
    checkedBags,
    estimateStandardWithBag,
    baselinePrice: 0,
    purchasePrice: resolvedPurchasePrice,
    nonFareExtrasAmount: isBooked ? resolvedNonFareExtras : null,
    targetPrice: input.targetPrice ?? null,
    currentPrice: 0,
    minDropDollar: input.minDropDollar ?? null,
    minDropPercent: input.minDropPercent ?? null,
    status: initialStatus,
    isPaused: initialIsPaused,
    earliestDeparture: input.earliestDeparture || null,
    latestDeparture: input.latestDeparture || null,
    noRedeye: input.noRedeye ? 1 : 0,
    priceTrackingDirection: input.priceTrackingDirection || 'drop',
    minIncreaseDollar: input.minIncreaseDollar ?? null,
    minIncreasePercent: input.minIncreasePercent ?? null,
    maxStops: input.maxStops ?? null,
    monitorRouteAlternatives: input.monitorRouteAlternatives ? 1 : 0,
    bookingDate: input.bookingDate ?? null,
    isManual: 0,
    maxLayoverMinutes: input.maxLayoverMinutes ?? null,
    excludedConnectingAirports: input.excludedConnectingAirports ?? null,
    maxTotalDurationMinutes: input.maxTotalDurationMinutes ?? null,
    nextCheckAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    disableNotifications: input.disableNotifications ? 1 : 0,
  };

  const searchResult = await executeSearchStrategy(probeFlight, settings, {
    searchToken: input.searchToken,
  });

  if (searchResult.status === 'Success' && searchResult.price !== null) {
    liveSearchResultPrice = searchResult.price;
    if (!baselinePrice || baselinePrice <= 0) {
      baselinePrice = isBooked && resolvedPurchasePrice ? resolvedPurchasePrice : searchResult.price;
    }
    initialAirline = searchResult.leadingAirline || initialAirline;
    initialFlightNumber = searchResult.leadingFlightNumber || initialFlightNumber;
    initialDepartureTime = searchResult.matchedDepartureTime || initialDepartureTime;
    initialArrivalTime = searchResult.matchedArrivalTime || initialArrivalTime;
    initialArrivalDayOffset = searchResult.matchedArrivalDayOffset ?? initialArrivalDayOffset;
    if (isRoundTrip) {
      initialReturnDepartureTime =
        searchResult.matchedReturnDepartureTime || initialReturnDepartureTime;
      initialReturnArrivalTime =
        searchResult.matchedReturnArrivalTime || initialReturnArrivalTime;
      initialReturnArrivalDayOffset =
        searchResult.matchedReturnArrivalDayOffset ?? initialReturnArrivalDayOffset;
    }
    initialMetadata = searchResult.itineraries ? JSON.stringify(searchResult.itineraries) : null;
    initialDegradedFilters = normalizeDegradedFilters(searchResult.degradedFilters);
    initialSearchWarnings = serializeSearchWarnings(searchResult.searchWarnings);
    initialStandardFareEstimated = Boolean(searchResult.standardFareEstimated);
    initialSourceUsed = searchResult.sourceUsed || null;
    initialScraperEngine = normalizeScraperEngine(searchResult.scraperEngine);

    if (searchResult.sourceUsed) {
      settingsDb.incrementApiUsage(searchResult.sourceUsed, searchResult.creditsUsed ?? 1);
    }
  } else if (!isBooked) {
    const returnAirportsReason =
      returnAirports.returnOrigin || returnAirports.returnDestination
        ? [RETURN_AIRPORTS_NEED_MAIN_SOURCE, searchResult.errorMessage]
            .filter((text, i, all) => text && all.indexOf(text) === i)
            .join(' ')
        : null;
    const errorMsg =
      isLimitedListMiss(searchResult.status, searchResult.searchWarnings)
        ? `${NO_MATCHING_TRIPS_LISTED} Try again later, or try other airports or dates.`
        : searchResult.status === 'SoldOut'
        ? 'No flights found for this route and date across active data sources. Please verify airport codes or try another date.'
        : searchResult.status === 'RateLimited'
        ? returnAirportsReason || 'Active data sources are currently rate-limited. Please wait a few moments or configure an alternative provider in Settings.'
        : returnAirportsReason || `Live fare lookup failed across all active data sources (${searchResult.status}). Please verify the route, carrier, and date, or check provider credentials in Settings.`;

    throw new FlightServiceError(400, 'bad_request', errorMsg);
  } else if (!baselinePrice || baselinePrice <= 0) {
    baselinePrice = resolvedPurchasePrice!;
  }

  const resolvedBaseline = baselinePrice!;
  const currentPrice = liveSearchResultPrice ?? resolvedBaseline;
  const isRouteMode = input.searchMode === 'Route';
  const finalAirline = isRouteMode ? (effectiveAirline || '') : (effectiveAirline || initialAirline || '');
  const finalBookingAirline = effectiveBookingAirline || finalAirline || null;
  const finalFlightNumber = isRouteMode ? null : (effectiveFlightNumber || initialFlightNumber);

  settings = settingsDb.get();
  const nextCheckAt = calculateNextCheck(
    {
      ...probeFlight,
      baselinePrice: resolvedBaseline,
      currentPrice,
      airline: finalAirline,
      flightNumber: finalFlightNumber,
      legs: serializedLegs,
    },
    settings
  );

  const newFlightId = db.transaction(() => {
    const id = flightDb.create({
      ...input,
      tripType: effectiveTripType,
      departureFlexDays: effectiveDepartureFlexDays,
      departureFlexDirection: effectiveDepartureFlexDirection,
      returnDate: effectiveReturnDate,
      origin: effectiveOrigin,
      destination: effectiveDestination,
      departureTime: initialDepartureTime,
      arrivalTime: initialArrivalTime,
      arrivalDayOffset: initialArrivalDayOffset,
      returnDepartureTime: initialReturnDepartureTime,
      returnArrivalTime: initialReturnArrivalTime,
      returnArrivalDayOffset: initialReturnArrivalDayOffset,
      airline: finalAirline,
      bookingAirline: finalBookingAirline,
      flightNumber: finalFlightNumber,
      legs: serializedLegs,
      returnAirline: isRouteMode ? null : effectiveReturnAirline,
      returnFlightNumber: isRouteMode ? null : effectiveReturnFlightNumber,
      returnLegs: isRouteMode ? null : serializedReturnLegs,
      ...returnAirports,
      pnr: cleanPnr,
      operatingPnr: cleanOperatingPnr,
      cabinClass: input.cabinClass,
      fareTier: input.fareTier,
      passengers,
      carryOnBags,
      checkedBags,
      estimateStandardWithBag,
      baselinePrice: resolvedBaseline,
      purchasePrice: resolvedPurchasePrice,
      nonFareExtrasAmount: isBooked ? resolvedNonFareExtras : null,
      minDropDollar: input.minDropDollar ?? null,
      minDropPercent: input.minDropPercent ?? null,
      maxStops: input.maxStops ?? null,
      taxesAmount: null,
      taxesCurrency: null,
      disableNotifications: input.disableNotifications ? 1 : 0,
      noRedeye: input.noRedeye ? 1 : 0,
      priceTrackingDirection: input.priceTrackingDirection || 'drop',
      monitorRouteAlternatives: initialIsPaused === 1 ? 0 : (input.monitorRouteAlternatives ? 1 : 0),
      maxLayoverMinutes: input.maxLayoverMinutes ?? null,
      excludedConnectingAirports: input.excludedConnectingAirports ?? null,
      maxTotalDurationMinutes: input.maxTotalDurationMinutes ?? null,
      currentPrice,
      status: initialStatus,
      isPaused: initialIsPaused,
      isManual: 0,
      nextCheckAt: initialIsPaused === 1 ? null : nextCheckAt,
    });

    if (isBooked && resolvedPurchasePrice && resolvedPurchasePrice > 0) {
      historyDb.insert(id, resolvedPurchasePrice, 'Booked', {
        airline: effectiveAirline || initialAirline,
        flightNumber: effectiveFlightNumber || initialFlightNumber,
        metadata: JSON.stringify({
          milestone: 'Purchased Flight',
          pnr: input.pnr || null,
          nonFareExtrasAmount: resolvedNonFareExtras,
        }),
        sourceUsed: 'Price Paid',
      });
    }

    const serializedInitialDegraded = serializeDegradedFilters(initialDegradedFilters);
    if (liveSearchResultPrice !== null) {
      historyDb.insert(id, liveSearchResultPrice, 'Success', {
        airline: initialAirline,
        flightNumber: initialFlightNumber,
        metadata: initialMetadata,
        degradedFilters: serializedInitialDegraded,
        searchWarnings: initialSearchWarnings,
        standardFareEstimated: initialStandardFareEstimated ? 1 : 0,
        sourceUsed: initialSourceUsed,
        scraperEngine: initialScraperEngine,
      });
    } else if (!isBooked) {
      historyDb.insert(id, resolvedBaseline, 'Success', {
        airline: initialAirline,
        flightNumber: initialFlightNumber,
        metadata: initialMetadata,
        degradedFilters: serializedInitialDegraded,
        searchWarnings: initialSearchWarnings,
        standardFareEstimated: initialStandardFareEstimated ? 1 : 0,
        sourceUsed: initialSourceUsed,
        scraperEngine: initialScraperEngine,
      });
    }

    return id;
  })();

  return {
    flight: flightDb.getById(newFlightId)!,
    initialCheckExecuted: true,
    providerUsed: initialSourceUsed,
    scraperEngine: initialScraperEngine,
    degradedFilters: initialDegradedFilters,
    standardFareEstimated: initialStandardFareEstimated,
  };
}