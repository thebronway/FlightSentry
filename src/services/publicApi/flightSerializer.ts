import { CabinClass, DegradedFilterType, FareTier, Flight, FlightStatus, IgnoredItineraryRule, PriceHistory, PriceTrackingDirection, ScraperEngine, SearchMode, SearchWarningType, Settings, TrackedFlightLeg, TripType } from '@/types';
import { parseDegradedFilters } from '@/utils/degradedFilters';
import { normalizeSearchWarnings } from '@/utils/searchWarnings';
import { formatTripRoute, hasDifferentReturnAirports } from '@/utils/returnAirports';
import { resolveFlightScraperEngine } from '@/utils/scraperEngine';
import { getLayoverAirports, parseFlightLegs } from '@/utils/flightLegs';
import { isBookedFlight, parseItineraryMetadata } from '@/utils/flightHelpers';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { expandFlexDateWindow, normalizeDepartureFlexDays, normalizeDepartureFlexDirection, resolveWinningFlexDate } from '@/utils/flexDates';
import { filterOutIgnoredItineraries, parseIgnoredItineraries } from '@/utils/ignoredItineraries';
import { CoLocationInfo, getActiveCoLocationBadge, getCoLocationInfo } from '@/utils/coLocations';
import { resolveAllianceKey } from '@/utils/airlineThemes';
import { CarrierMatrixRow, StopComparisonMetrics, computeCarrierMatrix, computeStopComparisonMetrics, isConnectingItinerary, isNonstopItinerary } from '@/utils/routeIntelligence';

export interface PublicFlightStopBreakdown {
  nonstop: number | null;
  withStops: number | null;
}

export interface PublicFlightSummary {
  id: number;
  searchMode: SearchMode;
  tripType: TripType;
  status: FlightStatus;
  isPaused: boolean;
  origin: string | null;
  destination: string | null;
 departureDate: string;
  departureFlexDays: number;
  departureFlexDirection: 'both' | 'before' | 'after';
  flexDateWindow: string[] | null;
  winningDepartureDate: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  arrivalDayOffset: number | null;
  returnDate: string | null;
  returnDepartureTime: string | null;
  returnArrivalTime: string | null;
  returnArrivalDayOffset: number | null;
  airline: string;
  bookingAirline: string | null;
  flightNumber: string | null;
  legs: TrackedFlightLeg[];
  layoverAirports: string[];
  returnAirline: string | null;
  returnFlightNumber: string | null;
  returnLegs: TrackedFlightLeg[];
  returnLayoverAirports: string[];
  returnOrigin: string | null;
  returnDestination: string | null;
  ignoredItineraries: IgnoredItineraryRule[];
  pnr: string | null;
  operatingPnr: string | null;
  fareTier: FareTier;
  cabinClass: CabinClass;
  passengers: number;
  carryOnBags: number;
  checkedBags: number;
  estimateStandardWithBag: boolean;
  currency: string;
  taxesAmount: number | null;
  taxesCurrency: string | null;
  isManual: boolean;
  monitorRouteAlternatives: boolean;
  maxStops: number | null;
  noRedeye: boolean;
  currentPrice: number;
  totalCurrentPrice: number;
  baselinePrice: number;
  purchasePrice: number | null;
  originalPurchasePrice: number | null;
  nonFareExtrasAmount: number | null;
  totalPaidPrice: number | null;
  totalGroupPaidPrice: number | null;
  targetPrice: number | null;
  allTimeLow: number | null;
  allTimeHigh: number | null;
  priceDelta: number | null;
  priceDeltaPercent: number | null;
  stopBreakdown: PublicFlightStopBreakdown;
  degradedFilters: DegradedFilterType[];
  searchWarnings: SearchWarningType[];
  standardFareEstimated: boolean;
  latestSourceUsed: string | null;
  latestScraperEngine: ScraperEngine | null;
  notes: string | null;
  bookingDate: string | null;
  nextCheckAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicFlightDetail extends PublicFlightSummary {
  alliances: {
    included: string[];
    excluded: string[];
  };
  coLocations: {
    origin: CoLocationInfo | null;
    destination: CoLocationInfo | null;
    originBadge: string | null;
    destinationBadge: string | null;
  };
  alertThresholds: {
    direction: PriceTrackingDirection;
    disableNotifications: boolean;
    minDropDollar: number | null;
    minDropPercent: number | null;
    minIncreaseDollar: number | null;
    minIncreasePercent: number | null;
    targetPrice: number | null;
  };
  scheduleCadence: {
    nextCheckAt: string | null;
    override: Record<string, unknown> | null;
    effectiveHours: {
      farOut: number;
      standard: number;
      finalStretch: number;
    };
    checkStartTime: string;
  };
  searchPreferences: {
    earliestDeparture: string | null;
    latestDeparture: string | null;
    noRedeye: boolean;
    maxStops: number | null;
    maxLayoverMinutes: number | null;
    excludedConnectingAirports: string[];
    maxTotalDurationMinutes: number | null;
    includedAirlines: string[];
    excludedAirlines: string[];
    monitorRouteAlternatives: boolean;
  };
  stopMetrics: StopComparisonMetrics;
  competitorBreakdown: CarrierMatrixRow[];
}

function parseTokenList(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function extractAllianceList(airlinesOrAlliances?: string | null): string[] {
  const result = new Set<string>();
  for (const token of parseTokenList(airlinesOrAlliances)) {
    const resolved = resolveAllianceKey(token);
    if (resolved) {
      result.add(resolved);
    }
  }
  return Array.from(result);
}

function extractCarrierOnlyList(airlinesOrAlliances?: string | null): string[] {
  return parseTokenList(airlinesOrAlliances).filter(
    (token) => !resolveAllianceKey(token)
  );
}

function extractLatestStopBreakdown(flight: Flight): PublicFlightStopBreakdown {
  const valid = filterOutIgnoredItineraries(
    parseItineraryMetadata(flight.latestMetadata).filter(
      (it) => typeof it.price === 'number' && it.price > 0
    ),
    flight.ignoredItineraries
  );
  if (valid.length > 0) {
    const nonstopPrices = valid.filter(isNonstopItinerary).map((it) => it.price);
    const withStopsPrices = valid.filter(isConnectingItinerary).map((it) => it.price);
    return {
      nonstop: nonstopPrices.length > 0 ? Math.min(...nonstopPrices) : null,
      withStops: withStopsPrices.length > 0 ? Math.min(...withStopsPrices) : null,
    };
  }

  if (flight.maxStops === 0 && flight.currentPrice > 0) {
    return {
      nonstop: flight.currentPrice,
      withStops: null,
    };
  }

  return {
    nonstop: null,
    withStops: null,
  };
}

export function serializePublicFlightSummary(
  flight: Flight,
  defaultCurrency = 'USD'
): PublicFlightSummary {
  const isBooked = isBookedFlight(flight);
  const benchmark =
    isBooked && flight.purchasePrice && flight.purchasePrice > 0
      ? flight.purchasePrice
      : flight.baselinePrice;

  const paxCount =
    typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const purchaseBreakdown = resolveFlightPurchaseBreakdown(flight);

  let priceDelta: number | null = null;
  let priceDeltaPercent: number | null = null;
  if (benchmark > 0 && flight.currentPrice > 0) {
    priceDelta = Math.round((flight.currentPrice - benchmark) * 100) / 100;
    priceDeltaPercent = Math.round((priceDelta / benchmark) * 10000) / 100;
  }

  const parsedOutboundLegs = parseFlightLegs(flight.legs);
  const parsedReturnLegs = parseFlightLegs(flight.returnLegs);
  const effectiveTripType =
    flight.tripType === 'round_trip' && flight.returnDate ? 'round_trip' : 'one_way';
  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: effectiveTripType,
    searchMode: flight.searchMode,
  });
  const flexDirection =
    flexDays > 0 ? normalizeDepartureFlexDirection(flight.departureFlexDirection) : 'both';
  const winningFlex = flexDays > 0 ? resolveWinningFlexDate(flight) : null;

  return {
    id: flight.id,
    searchMode: flight.searchMode,
    tripType: effectiveTripType,
    status: flight.status,
    isPaused: flight.isPaused === 1,
    origin: flight.origin ?? null,
    destination: flight.destination ?? null,
    departureDate: flight.departureDate,
    departureFlexDays: flexDays,
    departureFlexDirection: flexDirection,
    flexDateWindow:
      flexDays > 0
        ? expandFlexDateWindow(flight.departureDate, flexDays, { direction: flexDirection })
        : null,
    winningDepartureDate: winningFlex?.date ?? null,
    departureTime: flight.departureTime ?? null,
    arrivalTime: flight.arrivalTime ?? null,
    arrivalDayOffset: flight.arrivalDayOffset ?? null,
    returnDate: flight.returnDate ?? null,
    returnDepartureTime: flight.returnDepartureTime ?? null,
    returnArrivalTime: flight.returnArrivalTime ?? null,
    returnArrivalDayOffset: flight.returnArrivalDayOffset ?? null,
    airline: flight.airline,
    bookingAirline: flight.bookingAirline ?? null,
    flightNumber: flight.flightNumber ?? null,
    legs: parsedOutboundLegs,
    layoverAirports: getLayoverAirports(parsedOutboundLegs),
    returnAirline: flight.returnAirline ?? null,
    returnFlightNumber: flight.returnFlightNumber ?? null,
    returnLegs: parsedReturnLegs,
    returnLayoverAirports: getLayoverAirports(parsedReturnLegs),
    returnOrigin: flight.returnOrigin ?? null,
    returnDestination: flight.returnDestination ?? null,
    ignoredItineraries: parseIgnoredItineraries(flight.ignoredItineraries),
    pnr: flight.pnr ?? null,
    operatingPnr: flight.operatingPnr ?? null,
    fareTier: flight.fareTier,
    cabinClass: flight.cabinClass,
    passengers: paxCount,
    carryOnBags: flight.carryOnBags ?? 0,
    checkedBags: flight.checkedBags ?? 0,
    estimateStandardWithBag: (flight.estimateStandardWithBag ?? 1) === 1,
    currency: (flight.currency || defaultCurrency || 'USD').trim(),
    taxesAmount: flight.taxesAmount ?? null,
    taxesCurrency: flight.taxesCurrency ?? null,
    isManual: flight.isManual === 1,
    monitorRouteAlternatives: flight.monitorRouteAlternatives === 1,
    maxStops: flight.maxStops ?? null,
    noRedeye: flight.noRedeye === 1,
    currentPrice: flight.currentPrice,
    totalCurrentPrice: Math.round(flight.currentPrice * paxCount * 100) / 100,
    baselinePrice: flight.baselinePrice,
    purchasePrice: flight.purchasePrice ?? null,
    originalPurchasePrice: flight.originalPurchasePrice ?? null,
    nonFareExtrasAmount: purchaseBreakdown.hasExtras ? purchaseBreakdown.perPersonExtras : null,
    totalPaidPrice: purchaseBreakdown.hasPurchasePrice ? purchaseBreakdown.perPersonTotalPaid : null,
    totalGroupPaidPrice: purchaseBreakdown.hasPurchasePrice ? purchaseBreakdown.groupTotalPaid : null,
    targetPrice: flight.targetPrice ?? null,
    allTimeLow: flight.allTimeLow ?? null,
    allTimeHigh: flight.allTimeHigh ?? null,
    priceDelta,
    priceDeltaPercent,
    stopBreakdown: extractLatestStopBreakdown(flight),
    degradedFilters: parseDegradedFilters(flight.latestDegradedFilters),
    searchWarnings: normalizeSearchWarnings(flight.latestSearchWarnings),
    standardFareEstimated: flight.latestStandardFareEstimated === 1,
    latestSourceUsed: flight.latestSourceUsed ?? null,
    latestScraperEngine: resolveFlightScraperEngine(flight),
    notes: flight.notes ?? null,
    bookingDate: flight.bookingDate ?? null,
    nextCheckAt: flight.nextCheckAt,
    createdAt: flight.createdAt,
    updatedAt: flight.updatedAt,
  };
}

export function serializePublicFlightDetail(
  flight: Flight,
  history: PriceHistory[],
  settings: Settings
): PublicFlightDetail {
  const summary = serializePublicFlightSummary(
    flight,
    settings.currency || 'USD'
  );

  let parsedOverride: Record<string, unknown> | null = null;
  let effectiveFarOut = settings.scheduleFarOut;
  let effectiveStandard = settings.scheduleStandard;
  let effectiveFinalStretch = settings.scheduleFinalStretch;

  if (flight.scheduleOverride) {
    try {
      const ov = JSON.parse(flight.scheduleOverride);
      if (ov && typeof ov === 'object') {
        parsedOverride = ov;
        if (ov.farOut !== undefined && ov.farOut !== null && ov.farOut !== '') {
          effectiveFarOut = Number(ov.farOut);
        }
        if (
          ov.standard !== undefined &&
          ov.standard !== null &&
          ov.standard !== ''
        ) {
          effectiveStandard = Number(ov.standard);
        }
        if (
          ov.finalStretch !== undefined &&
          ov.finalStretch !== null &&
          ov.finalStretch !== ''
        ) {
          effectiveFinalStretch = Number(ov.finalStretch);
        }
      }
    } catch {
      // Ignore invalid JSON override
    }
  }

  const routeLabel =
    flight.origin && flight.destination
      ? hasDifferentReturnAirports(flight)
        ? formatTripRoute(flight)
        : `${flight.origin} → ${flight.destination}`
      : undefined;

  return {
    ...summary,
    alliances: {
      included: extractAllianceList(flight.includedAirlines),
      excluded: extractAllianceList(flight.excludedAirlines),
    },
    coLocations: {
      origin: getCoLocationInfo(flight.origin),
      destination: getCoLocationInfo(flight.destination),
      originBadge: getActiveCoLocationBadge(flight.origin),
      destinationBadge: getActiveCoLocationBadge(flight.destination),
    },
    alertThresholds: {
      direction: flight.priceTrackingDirection || 'drop',
      disableNotifications: flight.disableNotifications === 1,
      minDropDollar: flight.minDropDollar ?? null,
      minDropPercent: flight.minDropPercent ?? null,
      minIncreaseDollar: flight.minIncreaseDollar ?? null,
      minIncreasePercent: flight.minIncreasePercent ?? null,
      targetPrice: flight.targetPrice ?? null,
    },
    scheduleCadence: {
      nextCheckAt: flight.nextCheckAt,
      override: parsedOverride,
      effectiveHours: {
        farOut: effectiveFarOut,
        standard: effectiveStandard,
        finalStretch: effectiveFinalStretch,
      },
      checkStartTime: settings.checkStartTime || '06:00',
    },
    searchPreferences: {
      earliestDeparture: flight.earliestDeparture ?? null,
      latestDeparture: flight.latestDeparture ?? null,
      noRedeye: flight.noRedeye === 1,
      maxStops: flight.maxStops ?? null,
      maxLayoverMinutes: flight.maxLayoverMinutes ?? null,
      excludedConnectingAirports: parseTokenList(
        flight.excludedConnectingAirports
      ),
      maxTotalDurationMinutes: flight.maxTotalDurationMinutes ?? null,
      includedAirlines: extractCarrierOnlyList(flight.includedAirlines),
      excludedAirlines: extractCarrierOnlyList(flight.excludedAirlines),
      monitorRouteAlternatives: flight.monitorRouteAlternatives === 1,
    },
    stopMetrics: computeStopComparisonMetrics(history, flight),
    competitorBreakdown: computeCarrierMatrix(history, routeLabel, flight.ignoredItineraries),
  };
}