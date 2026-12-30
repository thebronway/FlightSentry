import { FareTier, CabinClass, DepartureFlexDays, DepartureFlexDirection, PriceTrackingDirection, Flight, Settings, TrackedFlightLeg, TripType } from '@/types';
import { normalizeDepartureFlexDays, normalizeDepartureFlexDirection } from '@/utils/flexDates';
import { resolveCarrierInput } from '@/utils/airline';
import { getTodayDateString } from '@/utils/date';
import { isPointsCurrency } from '@/utils/format';
import { parseFlightLegs } from '@/utils/flightLegs';
import { isBookedFlight } from '@/utils/flightHelpers';
import { PurchaseInputScale, resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';

export { resolveCarrierInput };

export type TrackingOption = 'route_watch' | 'flight_watch' | 'flight_booked';
export type PaymentType = 'cash' | 'points';
export type ItineraryType = 'nonstop' | 'layover';

export interface FlightFormState {
  trackingType: TrackingOption;
  tripType: TripType;
  paymentType: PaymentType;
  isManual: boolean;
  showRouteDetails: boolean;
  origin: string;
  destination: string;
  departureDate: string;
  departureFlexDays: DepartureFlexDays;
  departureFlexDirection: DepartureFlexDirection;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  returnDate: string;
  returnDepartureTime: string;
  returnArrivalTime: string;
  returnArrivalDayOffset: number;
  /** Blank when the return leaves from the outbound destination */
  returnOrigin: string;
  /** Blank when the return arrives at the outbound origin */
  returnDestination: string;
  bookingDate: string;
  airline: string;
  bookingAirline: string;
  flightNumber: string;
  legs: TrackedFlightLeg[];
  returnAirline: string;
  returnFlightNumber: string;
  returnLegs: TrackedFlightLeg[];
  includedAirlines: string;
  excludedAirlines: string;
  pnr: string;
  operatingPnr: string;
  fareTier: FareTier;
  cabinClass: CabinClass;
  passengers: number;
  carryOnBags: number;
  checkedBags: number;
  estimateStandardWithBag: boolean;
  baselinePrice: string;
  purchasePrice: string;
  nonFareExtrasAmount: string;
  purchaseInputScale: PurchaseInputScale;
  currency: string;
  taxesAmount: string;
  minDropDollar: string;
  minDropPercent: string;
  notes: string;
  overrideFarOut: string;
  overrideStandard: string;
  overrideFinalStretch: string;
  pauseTracking: boolean;
  disableNotifications: boolean;
  earliestDeparture: string;
  latestDeparture: string;
  noRedeye: boolean;
  maxStops: number | null;
  priceTrackingDirection: PriceTrackingDirection;
  minIncreaseDollar: string;
  minIncreasePercent: string;
  monitorRouteAlternatives: boolean;
  maxLayoverMinutes: number | null;
  excludedConnectingAirports: string;
  maxTotalDurationMinutes: number | null;
}

export const DEFAULT_FORM_STATE: FlightFormState = {
  trackingType: 'route_watch',
  tripType: 'one_way',
  paymentType: 'cash',
  isManual: false,
  showRouteDetails: false,
  origin: '',
  destination: '',
  departureDate: '',
  departureFlexDays: 0,
  departureFlexDirection: 'both',
  departureTime: '',
  arrivalTime: '',
  arrivalDayOffset: 0,
  returnDate: '',
  returnDepartureTime: '',
  returnArrivalTime: '',
  returnArrivalDayOffset: 0,
  returnOrigin: '',
  returnDestination: '',
  bookingDate: '',
  airline: '',
  bookingAirline: '',
  flightNumber: '',
  legs: [],
  returnAirline: '',
  returnFlightNumber: '',
  returnLegs: [],
  includedAirlines: '',
  excludedAirlines: '',
  pnr: '',
  operatingPnr: '',
  fareTier: 'Standard',
  cabinClass: 'economy',
  passengers: 1,
  carryOnBags: 0,
  checkedBags: 0,
  estimateStandardWithBag: true,
  baselinePrice: '',
  purchasePrice: '',
  nonFareExtrasAmount: '',
  purchaseInputScale: 'per_person',
  currency: '',
  taxesAmount: '',
  minDropDollar: '',
  minDropPercent: '',
  notes: '',
  overrideFarOut: '',
  overrideStandard: '',
  overrideFinalStretch: '',
  pauseTracking: false,
  disableNotifications: false,
  earliestDeparture: '',
  latestDeparture: '',
  noRedeye: false,
  maxStops: null,
  priceTrackingDirection: 'drop',
  minIncreaseDollar: '',
  minIncreasePercent: '',
  monitorRouteAlternatives: false,
  maxLayoverMinutes: null,
  excludedConnectingAirports: '',
  maxTotalDurationMinutes: null,
};

export function buildInitialFormState(
  initialFlight: Flight | null | undefined,
  defaultSettings: Settings | null,
  pointsList: string[]
): FlightFormState {
  const todayStr = getTodayDateString(defaultSettings?.timezone);

  if (!initialFlight) {
    const defaultPax = defaultSettings?.defaultPassengers ?? 1;
    return {
      ...DEFAULT_FORM_STATE,
      bookingDate: todayStr,
      currency: defaultSettings?.currency || 'USD',
      fareTier: defaultSettings?.defaultFareTier || 'Standard',
      cabinClass: defaultSettings?.defaultCabinClass || 'economy',
      passengers: defaultPax,
      purchaseInputScale: defaultPax > 1 ? 'group_total' : 'per_person',
      carryOnBags: defaultSettings?.defaultCarryOnBags ?? 0,
      checkedBags: defaultSettings?.defaultCheckedBags ?? 0,
      estimateStandardWithBag: (defaultSettings?.defaultEstimateStandardWithBag ?? 1) === 1,
      noRedeye: defaultSettings?.defaultNoRedeye === 1,
      maxStops:
        defaultSettings?.defaultMaxStops !== undefined && defaultSettings?.defaultMaxStops !== null
          ? defaultSettings.defaultMaxStops
          : null,
      includedAirlines: defaultSettings?.defaultIncludedAirlines || '',
      excludedAirlines: defaultSettings?.defaultExcludedAirlines || '',
      maxLayoverMinutes:
        defaultSettings?.defaultMaxLayoverMinutes !== undefined &&
        defaultSettings?.defaultMaxLayoverMinutes !== null
          ? defaultSettings.defaultMaxLayoverMinutes
          : null,
      excludedConnectingAirports: defaultSettings?.defaultExcludedConnectingAirports || '',
      maxTotalDurationMinutes:
        defaultSettings?.defaultMaxTotalDurationMinutes !== undefined &&
        defaultSettings?.defaultMaxTotalDurationMinutes !== null
          ? defaultSettings.defaultMaxTotalDurationMinutes
          : null,
    };
  }

  let farOut = '';
  let standard = '';
  let finalStretch = '';
  if (initialFlight.scheduleOverride) {
    try {
      const override = JSON.parse(initialFlight.scheduleOverride);
      farOut = override.farOut !== undefined && override.farOut !== null ? String(override.farOut) : '';
      standard = override.standard !== undefined && override.standard !== null ? String(override.standard) : '';
      finalStretch =
        override.finalStretch !== undefined && override.finalStretch !== null
          ? String(override.finalStretch)
          : '';
    } catch (e) {
      console.error('Failed to parse scheduleOverride', e);
    }
  }

  const isBooked = isBookedFlight(initialFlight);
  const trackingType: TrackingOption = isBooked
    ? 'flight_booked'
    : initialFlight.searchMode === 'FlightNumber' && Boolean(initialFlight.flightNumber)
    ? 'flight_watch'
    : 'route_watch';

  const isPoints = Boolean(
    initialFlight.currency &&
      (isPointsCurrency(initialFlight.currency) || pointsList.includes(initialFlight.currency))
  );
  const paymentType: PaymentType = isPoints ? 'points' : 'cash';
  const isManual = initialFlight.isManual === 1;
  const parsedInitialLegs = parseFlightLegs(initialFlight.legs);
  const parsedInitialReturnLegs = parseFlightLegs(initialFlight.returnLegs);
  const cleanInitialOperatingPnr = (initialFlight.operatingPnr || '').trim().toUpperCase();
  const cleanInitialPnr = (initialFlight.pnr || '').trim().toUpperCase();
  if (
    cleanInitialOperatingPnr &&
    cleanInitialOperatingPnr !== cleanInitialPnr &&
    (parsedInitialLegs.length >= 2 || parsedInitialReturnLegs.length >= 2) &&
    ![...parsedInitialLegs, ...parsedInitialReturnLegs].some((l) => Boolean(l.pnr))
  ) {
    if (parsedInitialLegs.length >= 2) {
      parsedInitialLegs[0] = { ...parsedInitialLegs[0], pnr: cleanInitialOperatingPnr };
    } else if (parsedInitialReturnLegs.length >= 2) {
      parsedInitialReturnLegs[0] = {
        ...parsedInitialReturnLegs[0],
        pnr: cleanInitialOperatingPnr,
      };
    }
  }
  const initialTripType: TripType =
    initialFlight.tripType === 'round_trip' && initialFlight.returnDate ? 'round_trip' : 'one_way';
  const initialPax = initialFlight.passengers ?? 1;
  const initialPurchaseScale: PurchaseInputScale =
    !isPoints && initialPax > 1 ? 'group_total' : 'per_person';
  const breakdown = resolveFlightPurchaseBreakdown(initialFlight);
  const hydratedPurchasePrice = !breakdown.hasPurchasePrice
    ? ''
    : isPoints
    ? String(initialFlight.purchasePrice)
    : initialPurchaseScale === 'group_total'
    ? String(breakdown.groupTotalPaid)
    : String(breakdown.perPersonTotalPaid);
  const hydratedExtras =
    !isPoints && breakdown.hasExtras
      ? initialPurchaseScale === 'group_total'
        ? String(breakdown.groupExtras)
        : String(breakdown.perPersonExtras)
      : '';

  return {
    trackingType,
    tripType: initialTripType,
    paymentType,
    isManual,
    showRouteDetails: parsedInitialLegs.length >= 2 || Boolean(initialFlight.origin && initialFlight.destination),
    origin: parsedInitialLegs[0]?.origin || initialFlight.origin || '',
    destination: parsedInitialLegs[parsedInitialLegs.length - 1]?.destination || initialFlight.destination || '',
    departureDate: initialFlight.departureDate || '',
    departureFlexDays: normalizeDepartureFlexDays(initialFlight.departureFlexDays, {
      tripType: initialTripType,
      searchMode: initialFlight.searchMode,
    }),
    departureFlexDirection: normalizeDepartureFlexDirection(initialFlight.departureFlexDirection),
    departureTime: initialFlight.departureTime || '',
    arrivalTime: initialFlight.arrivalTime || '',
    arrivalDayOffset: initialFlight.arrivalDayOffset ?? 0,
    returnDate: initialFlight.returnDate || '',
    returnDepartureTime: initialFlight.returnDepartureTime || '',
    returnArrivalTime: initialFlight.returnArrivalTime || '',
    returnArrivalDayOffset: initialFlight.returnArrivalDayOffset ?? 0,
    returnOrigin: initialFlight.returnOrigin || '',
    returnDestination: initialFlight.returnDestination || '',
    bookingDate: initialFlight.bookingDate || todayStr,
    airline: parsedInitialLegs[0]?.airline || initialFlight.airline || '',
    bookingAirline:
      initialFlight.bookingAirline &&
      initialFlight.bookingAirline !== (parsedInitialLegs[0]?.airline || initialFlight.airline)
        ? initialFlight.bookingAirline
        : '',
    flightNumber: parsedInitialLegs[0]?.flightNumber || initialFlight.flightNumber || '',
    legs: parsedInitialLegs,
    returnAirline: parsedInitialReturnLegs[0]?.airline || initialFlight.returnAirline || '',
    returnFlightNumber: parsedInitialReturnLegs[0]?.flightNumber || initialFlight.returnFlightNumber || '',
    returnLegs: parsedInitialReturnLegs,
    includedAirlines: initialFlight.includedAirlines || '',
    excludedAirlines: initialFlight.excludedAirlines || '',
    pnr: initialFlight.pnr || '',
    operatingPnr: initialFlight.operatingPnr || '',
    fareTier: initialFlight.fareTier || 'Standard',
    cabinClass: initialFlight.cabinClass || 'economy',
    passengers: initialPax,
    carryOnBags: initialFlight.carryOnBags ?? 0,
    checkedBags: initialFlight.checkedBags ?? 0,
    estimateStandardWithBag: (initialFlight.estimateStandardWithBag ?? 1) === 1,
    baselinePrice: initialFlight.baselinePrice ? String(initialFlight.baselinePrice) : '',
    purchasePrice: hydratedPurchasePrice,
    nonFareExtrasAmount: hydratedExtras,
    purchaseInputScale: initialPurchaseScale,
    currency: initialFlight.currency || defaultSettings?.currency || 'USD',
    taxesAmount:
      initialFlight.taxesAmount !== null &&
      initialFlight.taxesAmount !== undefined &&
      initialFlight.taxesAmount > 0
        ? String(initialFlight.taxesAmount)
        : '',
    minDropDollar:
      initialFlight.minDropDollar !== null && initialFlight.minDropDollar !== undefined
        ? String(initialFlight.minDropDollar)
        : '',
    minDropPercent:
      initialFlight.minDropPercent !== null && initialFlight.minDropPercent !== undefined
        ? String(initialFlight.minDropPercent)
        : '',
    notes: initialFlight.notes || '',
    overrideFarOut: farOut,
    overrideStandard: standard,
    overrideFinalStretch: finalStretch,
    pauseTracking: isPoints || isManual || initialFlight.isPaused === 1,
    disableNotifications: initialFlight.disableNotifications === 1,
    earliestDeparture: initialFlight.earliestDeparture || '',
    latestDeparture: initialFlight.latestDeparture || '',
    noRedeye: initialFlight.noRedeye === 1,
    maxStops:
      initialFlight.maxStops !== null && initialFlight.maxStops !== undefined
        ? initialFlight.maxStops
        : null,
    priceTrackingDirection: initialFlight.priceTrackingDirection || 'drop',
    minIncreaseDollar:
      initialFlight.minIncreaseDollar !== null && initialFlight.minIncreaseDollar !== undefined
        ? String(initialFlight.minIncreaseDollar)
        : '',
    minIncreasePercent:
      initialFlight.minIncreasePercent !== null && initialFlight.minIncreasePercent !== undefined
        ? String(initialFlight.minIncreasePercent)
        : '',
    monitorRouteAlternatives: initialFlight.monitorRouteAlternatives === 1,
    maxLayoverMinutes:
      initialFlight.maxLayoverMinutes !== null && initialFlight.maxLayoverMinutes !== undefined
        ? initialFlight.maxLayoverMinutes
        : null,
    excludedConnectingAirports: initialFlight.excludedConnectingAirports || '',
    maxTotalDurationMinutes:
      initialFlight.maxTotalDurationMinutes !== null &&
      initialFlight.maxTotalDurationMinutes !== undefined
        ? initialFlight.maxTotalDurationMinutes
        : null,
  };
}