import { Flight, SearchMode, Settings, TrackedFlightLeg } from '@/types';
import { isValidAirlineCode } from '@/utils/airline';
import { isMetroCode } from '@/utils/coLocations';
import { getTodayDateString } from '@/utils/date';
import { deriveOperatingPnrFromLegs, parseFlightLegs, serializeFlightLegs } from '@/utils/flightLegs';
import { normalizeBookingAmounts } from '@/utils/purchaseMath';
import { getReturnAirportIssue } from '@/utils/returnAirports';
import type { DataSourceStatusResult } from '@/utils/dataSourceStatus';
import type { DetectedRouteCandidate } from '@/hooks/useRouteLookup';
import { FlightFormState, resolveCarrierInput } from './formDefaults';

function normalizeTokenList(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .join(',');
}

function normalizeAirportSpec(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .join(',');
}

function normalizeLegsForComparison(legs: TrackedFlightLeg[]): string {
  return JSON.stringify(
    legs.map((leg) => ({
      airline: (leg.airline || '').trim().toUpperCase(),
      flightNumber: (leg.flightNumber || '').trim(),
      origin: (leg.origin || '').trim().toUpperCase(),
      destination: (leg.destination || '').trim().toUpperCase(),
    }))
  );
}

/**
 * Returns true only when changes affect flight search queries or fare matching
 * (not PNR, notes, booking metadata, alert thresholds, or schedule cadences).
 */
export function hasPriceRelevantFlightChanges(
  initialState: FlightFormState,
  currentState: FlightFormState
): boolean {
  if (
    initialState.tripType !== currentState.tripType ||
    normalizeAirportSpec(initialState.origin) !== normalizeAirportSpec(currentState.origin) ||
    normalizeAirportSpec(initialState.destination) !== normalizeAirportSpec(currentState.destination) ||
    normalizeAirportSpec(initialState.returnOrigin) !== normalizeAirportSpec(currentState.returnOrigin) ||
    normalizeAirportSpec(initialState.returnDestination) !== normalizeAirportSpec(currentState.returnDestination) ||
    (initialState.departureDate || '').trim() !== (currentState.departureDate || '').trim() ||
    initialState.departureFlexDays !== currentState.departureFlexDays ||
    (currentState.departureFlexDays > 0 &&
      initialState.departureFlexDirection !== currentState.departureFlexDirection) ||
    (initialState.returnDate || '').trim() !== (currentState.returnDate || '').trim() ||
    (initialState.airline || '').trim().toUpperCase() !== (currentState.airline || '').trim().toUpperCase() ||
    (initialState.flightNumber || '').trim() !== (currentState.flightNumber || '').trim() ||
    normalizeLegsForComparison(initialState.legs) !== normalizeLegsForComparison(currentState.legs) ||
    (initialState.returnAirline || '').trim().toUpperCase() !== (currentState.returnAirline || '').trim().toUpperCase() ||
    (initialState.returnFlightNumber || '').trim() !== (currentState.returnFlightNumber || '').trim() ||
    normalizeLegsForComparison(initialState.returnLegs) !== normalizeLegsForComparison(currentState.returnLegs) ||
    initialState.cabinClass !== currentState.cabinClass ||
    initialState.fareTier !== currentState.fareTier ||
    initialState.passengers !== currentState.passengers ||
    initialState.carryOnBags !== currentState.carryOnBags ||
    initialState.checkedBags !== currentState.checkedBags ||
    initialState.estimateStandardWithBag !== currentState.estimateStandardWithBag ||
    (initialState.currency || '').trim().toUpperCase() !== (currentState.currency || '').trim().toUpperCase()
  ) {
    return true;
  }

  const tracksRoutePool =
    currentState.trackingType === 'route_watch' || currentState.monitorRouteAlternatives;
  const initiallyTrackedRoutePool =
    initialState.trackingType === 'route_watch' || initialState.monitorRouteAlternatives;

  if (tracksRoutePool || initiallyTrackedRoutePool) {
    if (
      initialState.monitorRouteAlternatives !== currentState.monitorRouteAlternatives ||
      normalizeTokenList(initialState.includedAirlines) !== normalizeTokenList(currentState.includedAirlines) ||
      normalizeTokenList(initialState.excludedAirlines) !== normalizeTokenList(currentState.excludedAirlines) ||
      (initialState.maxStops ?? null) !== (currentState.maxStops ?? null) ||
      initialState.noRedeye !== currentState.noRedeye ||
      (initialState.earliestDeparture || '').trim() !== (currentState.earliestDeparture || '').trim() ||
      (initialState.latestDeparture || '').trim() !== (currentState.latestDeparture || '').trim() ||
      (initialState.maxLayoverMinutes ?? null) !== (currentState.maxLayoverMinutes ?? null) ||
      normalizeTokenList(initialState.excludedConnectingAirports) !==
        normalizeTokenList(currentState.excludedConnectingAirports) ||
      (initialState.maxTotalDurationMinutes ?? null) !== (currentState.maxTotalDurationMinutes ?? null)
    ) {
      return true;
    }
  }

  return false;
}

export function validateFlightForm(params: {
  formData: FlightFormState;
  draftAirline: string;
  draftBookingAirline: string;
  draftReturnAirline?: string;
  initialFlight?: Flight | null;
  defaultSettings: Settings | null;
  isPointsFlight: boolean;
  dsStatus: DataSourceStatusResult;
  detectedRoute: DetectedRouteCandidate | null;
}): string | null {
  const {
    formData,
    draftAirline,
    draftBookingAirline,
    draftReturnAirline = '',
    initialFlight,
    defaultSettings,
    isPointsFlight,
    dsStatus,
    detectedRoute,
  } = params;

  const todayStr = getTodayDateString(defaultSettings?.timezone);

  if (formData.departureDate < todayStr) {
    return 'Departure date cannot be in the past. Please select today or a future date.';
  }

  const isRoundTrip = formData.tripType === 'round_trip';
  if (isRoundTrip) {
    if (!formData.returnDate.trim()) {
      return 'Return date is required for round-trip flights.';
    }
    if (formData.returnDate < formData.departureDate) {
      return 'Return date must be on or after the outbound departure date.';
    }
    if (formData.trackingType !== 'route_watch') {
      const hasReturnLegs = formData.returnLegs.length >= 2;
      if (hasReturnLegs) {
        for (let i = 0; i < formData.returnLegs.length; i++) {
          const leg = formData.returnLegs[i];
          const legLabel = `Return Leg ${i + 1}`;
          if (!isValidAirlineCode(leg.airline)) {
            return `${legLabel}: Carrier must be a valid 2-character IATA airline code.`;
          }
          if (!leg.flightNumber || !/^\d+$/.test(leg.flightNumber.trim())) {
            return `${legLabel}: Numeric flight number is required.`;
          }
          if (!/^[A-Z]{3}$/.test(leg.origin) || isMetroCode(leg.origin)) {
            return `${legLabel}: Origin must be a single 3-letter IATA airport code.`;
          }
          if (!/^[A-Z]{3}$/.test(leg.destination) || isMetroCode(leg.destination)) {
            return `${legLabel}: Destination must be a single 3-letter IATA airport code.`;
          }
          if (leg.origin === leg.destination) {
            return `${legLabel}: Origin and destination airports must be different.`;
          }
        }
      } else {
        const resolvedRetCarrier = resolveCarrierInput(formData.returnAirline, draftReturnAirline);
        if (!resolvedRetCarrier || !isValidAirlineCode(resolvedRetCarrier)) {
          return "Return Carrier must be a valid 2-character IATA airline code (e.g. DL, BA).";
        }
        if (!formData.returnFlightNumber.trim() || !/^\d+$/.test(formData.returnFlightNumber.trim())) {
          return 'Return flight number is required for specific round-trip flights.';
        }
      }
    }
  }

  const hasLayoverLegs = formData.trackingType !== 'route_watch' && formData.legs.length >= 2;
  if (hasLayoverLegs) {
    for (let i = 0; i < formData.legs.length; i++) {
      const leg = formData.legs[i];
      const legLabel = `Leg ${i + 1}`;
      if (!isValidAirlineCode(leg.airline)) {
        return `${legLabel}: Carrier must be a valid 2-character IATA airline code (e.g. DL, B6).`;
      }
      if (!leg.flightNumber || !/^\d+$/.test(leg.flightNumber.trim())) {
        return `${legLabel}: Numeric flight number is required.`;
      }
      if (!/^[A-Z]{3}$/.test(leg.origin) || isMetroCode(leg.origin)) {
        return `${legLabel}: Origin must be a single 3-letter IATA airport code.`;
      }
      if (!/^[A-Z]{3}$/.test(leg.destination) || isMetroCode(leg.destination)) {
        return `${legLabel}: Destination must be a single 3-letter IATA airport code.`;
      }
      if (leg.origin === leg.destination) {
        return `${legLabel}: Origin and destination airports must be different.`;
      }
    }
    if (formData.legs[0].origin === formData.legs[formData.legs.length - 1].destination) {
      return 'Initial origin and final destination airports must be different.';
    }
  }

  const resolvedPrimaryAirline = resolveCarrierInput(formData.airline, draftAirline);
  const resolvedPrimaryBookingAirline = resolveCarrierInput(formData.bookingAirline, draftBookingAirline);

  if (formData.trackingType === 'route_watch') {
    if (!formData.origin.trim() || !formData.destination.trim()) {
      return 'Origin and destination airport codes are required for route watching.';
    }
  } else if (formData.trackingType === 'flight_watch') {
    if (!hasLayoverLegs) {
      if (!resolvedPrimaryAirline || !formData.flightNumber.trim()) {
        return 'Carrier and flight number are required to watch a specific flight.';
      }
      if (!isValidAirlineCode(resolvedPrimaryAirline)) {
        return "Carrier must be a valid 2-character IATA airline code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'.";
      }
    }
    if (resolvedPrimaryBookingAirline && !isValidAirlineCode(resolvedPrimaryBookingAirline)) {
      return "Booking Carrier must be a valid 2-character IATA airline code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'.";
    }
    if (!hasLayoverLegs && formData.showRouteDetails && (!formData.origin.trim() || !formData.destination.trim())) {
      return 'Please enter Origin and Destination airports, or uncheck route details to auto-detect.';
    }
    if (!hasLayoverLegs && !formData.origin.trim() && !detectedRoute?.origin) {
      return 'Origin airport is required. Please check "Specify Route Details" or ensure carrier and flight number are valid.';
    }
    if (isPointsFlight || formData.isManual) {
      const parsedBaseline = parseFloat(formData.baselinePrice);
      if (!formData.baselinePrice.trim() || Number.isNaN(parsedBaseline) || parsedBaseline <= 0) {
        return isPointsFlight
          ? 'Please enter a starting points rate greater than 0.'
          : 'Please enter an initial baseline fare greater than 0.';
      }
    }
  } else if (formData.trackingType === 'flight_booked') {
    if (!hasLayoverLegs) {
      if (!resolvedPrimaryAirline || !formData.flightNumber.trim()) {
        return 'Carrier and flight number are required for booked flights.';
      }
      if (!isValidAirlineCode(resolvedPrimaryAirline)) {
        return "Carrier must be a valid 2-character IATA airline code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'.";
      }
    }
    if (resolvedPrimaryBookingAirline && !isValidAirlineCode(resolvedPrimaryBookingAirline)) {
      return "Booking Carrier must be a valid 2-character IATA airline code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'.";
    }
    const parsedGrossPaid = parseFloat(formData.purchasePrice);
    if (!formData.purchasePrice.trim() || Number.isNaN(parsedGrossPaid) || parsedGrossPaid <= 0) {
      return 'Please enter the purchase price or points paid for this flight.';
    }
    if (!isPointsFlight && formData.nonFareExtrasAmount.trim() !== '') {
      const parsedExtras = parseFloat(formData.nonFareExtrasAmount);
      if (Number.isNaN(parsedExtras) || parsedExtras < 0) {
        return 'Non-fare extras must be zero or a positive amount.';
      }
      if (parsedExtras >= parsedGrossPaid) {
        return 'Non-fare extras must be less than total amount paid so tracked base airfare remains greater than zero.';
      }
    }
    if (!formData.bookingDate) {
      return 'Booking date is required.';
    }
    if (formData.bookingDate > todayStr) {
      return 'Booking date cannot be in the future.';
    }
    if (!hasLayoverLegs && formData.showRouteDetails && (!formData.origin.trim() || !formData.destination.trim())) {
      return 'Please enter Origin and Destination airports, or uncheck route details to auto-detect.';
    }
    if (!hasLayoverLegs && !formData.origin.trim() && !detectedRoute?.origin) {
      return 'Origin airport is required. Please check "Specify Route Details" or ensure carrier and flight number are valid.';
    }
  }

  if (formData.trackingType !== 'route_watch' && !formData.monitorRouteAlternatives) {
    const trimmedOrigin = formData.origin.trim().toUpperCase();
    const trimmedDest = formData.destination.trim().toUpperCase();
    if (trimmedOrigin && (!/^[A-Z]{3}$/.test(trimmedOrigin) || isMetroCode(trimmedOrigin))) {
      return 'Origin must be a single 3-letter IATA airport code in Flight mode (enable "Also Monitor Route Alternatives" for co-location clusters).';
    }
    if (trimmedDest && (!/^[A-Z]{3}$/.test(trimmedDest) || isMetroCode(trimmedDest))) {
      return 'Destination must be a single 3-letter IATA airport code in Flight mode (enable "Also Monitor Route Alternatives" for co-location clusters).';
    }
  }

  // Connecting return legs name their own airports
  if (isRoundTrip && (formData.trackingType === 'route_watch' || formData.returnLegs.length < 2)) {
    const returnAirportIssue = getReturnAirportIssue(
      {
        tripType: 'round_trip',
        origin: formData.origin.trim() || detectedRoute?.origin,
        destination: formData.destination.trim() || detectedRoute?.destination,
        returnOrigin: formData.returnOrigin,
        returnDestination: formData.returnDestination,
      },
      { singleAirportOnly: formData.trackingType !== 'route_watch' && !formData.monitorRouteAlternatives }
    );
    if (returnAirportIssue) return `${returnAirportIssue.message}.`;
  }

  if (!initialFlight && !dsStatus.available && !isPointsFlight && !formData.isManual) {
    return `${dsStatus.reason || 'No active data sources available.'} Enable Manual Tracking Mode, switch to Points / Miles, or activate a data source in Settings.`;
  }

  if (
    isPointsFlight &&
    formData.trackingType === 'flight_booked' &&
    formData.taxesAmount.trim() !== ''
  ) {
    const rawTaxes = parseFloat(formData.taxesAmount);
    if (Number.isNaN(rawTaxes) || rawTaxes < 0) {
      return 'Taxes & fees must be zero or a positive amount.';
    }
  }

  return null;
}

export function buildFlightPayload(params: {
  formData: FlightFormState;
  draftAirline: string;
  draftBookingAirline: string;
  draftReturnAirline?: string;
  defaultSettings: Settings | null;
  isPointsFlight: boolean;
  detectedRoute: DetectedRouteCandidate | null;
}) {
  const {
    formData,
    draftAirline,
    draftBookingAirline,
    draftReturnAirline = '',
    defaultSettings,
    isPointsFlight,
    detectedRoute,
  } = params;
  const isAutomatedDisabled = isPointsFlight || formData.isManual || formData.pauseTracking;

  const scheduleOverride =
    !isAutomatedDisabled &&
    (formData.overrideFarOut !== '' || formData.overrideStandard !== '' || formData.overrideFinalStretch !== '')
      ? JSON.stringify({
          farOut: formData.overrideFarOut !== '' ? parseInt(formData.overrideFarOut, 10) : undefined,
          standard: formData.overrideStandard !== '' ? parseInt(formData.overrideStandard, 10) : undefined,
          finalStretch:
            formData.overrideFinalStretch !== '' ? parseInt(formData.overrideFinalStretch, 10) : undefined,
        })
      : null;

  const isBookedMode = formData.trackingType === 'flight_booked';
  const rawGrossPaid =
    isBookedMode && formData.purchasePrice.trim() !== '' ? parseFloat(formData.purchasePrice) : null;
  const rawExtrasInput =
    isBookedMode && !isPointsFlight && formData.nonFareExtrasAmount.trim() !== ''
      ? parseFloat(formData.nonFareExtrasAmount)
      : null;

  const normalizedBooking =
    rawGrossPaid !== null && !Number.isNaN(rawGrossPaid) && rawGrossPaid > 0
      ? normalizeBookingAmounts({
          isPoints: isPointsFlight,
          passengers: formData.passengers,
          inputScale: isPointsFlight
            ? 'per_person'
            : formData.passengers > 1
            ? formData.purchaseInputScale
            : 'per_person',
          totalPaid: rawGrossPaid,
          nonFareExtras:
            rawExtrasInput !== null && !Number.isNaN(rawExtrasInput) ? rawExtrasInput : null,
        })
      : null;

  const parsedPurchase = normalizedBooking ? normalizedBooking.perPersonBaseFare : null;
  const parsedNonFareExtras = normalizedBooking ? normalizedBooking.perPersonExtras : null;

  const rawTaxes =
    isPointsFlight && isBookedMode && formData.taxesAmount.trim() !== ''
      ? parseFloat(formData.taxesAmount)
      : null;
  const normalizedTaxesAmount = rawTaxes !== null && !Number.isNaN(rawTaxes) && rawTaxes > 0 ? rawTaxes : null;
  const normalizedTaxesCurrency = normalizedTaxesAmount
    ? (defaultSettings?.currency || 'USD').trim().toUpperCase()
    : null;

  let parsedBaseline = formData.baselinePrice ? parseFloat(formData.baselinePrice) : null;
  if (!parsedBaseline && parsedPurchase) {
    parsedBaseline = parsedPurchase;
  }

  const isRoundTrip = formData.tripType === 'round_trip';
  const effectiveSearchModeVal: SearchMode = formData.trackingType === 'route_watch' ? 'Route' : 'FlightNumber';
  const serializedLegs =
    effectiveSearchModeVal === 'FlightNumber' && formData.legs.length >= 2
      ? serializeFlightLegs(formData.legs)
      : null;
  const serializedReturnLegs =
    isRoundTrip && effectiveSearchModeVal === 'FlightNumber' && formData.returnLegs.length >= 2
      ? serializeFlightLegs(formData.returnLegs)
      : null;
  const resolvedReturnAirline = resolveCarrierInput(formData.returnAirline, draftReturnAirline);
  const cleanReturnAirline = isRoundTrip
    ? serializedReturnLegs
      ? formData.returnLegs[0].airline.trim().toUpperCase()
      : resolvedReturnAirline || null
    : null;
  const cleanReturnFlightNum =
    isRoundTrip && effectiveSearchModeVal === 'FlightNumber'
      ? serializedReturnLegs
        ? formData.returnLegs[0].flightNumber.trim()
        : formData.returnFlightNumber.trim() || null
      : null;

  const effectiveOrigin = serializedLegs
    ? formData.legs[0].origin.toUpperCase()
    : (formData.origin.trim() || detectedRoute?.origin || '').toUpperCase();
  const effectiveDest = serializedLegs
    ? formData.legs[formData.legs.length - 1].destination.toUpperCase()
    : (formData.destination.trim() || detectedRoute?.destination || '').toUpperCase();

  const resolvedPrimaryAirline = resolveCarrierInput(formData.airline, draftAirline);
  const resolvedPrimaryBookingAirline = resolveCarrierInput(formData.bookingAirline, draftBookingAirline);

  const cleanAirline = serializedLegs
    ? formData.legs[0].airline.trim().toUpperCase()
    : resolvedPrimaryAirline || '';
  const cleanBookingAirline = resolvedPrimaryBookingAirline || '';
  const cleanFlightNum = serializedLegs
    ? formData.legs[0].flightNumber.trim()
    : effectiveSearchModeVal === 'FlightNumber' && formData.flightNumber.trim()
    ? formData.flightNumber.trim()
    : null;

  return {
    isAutomatedDisabled,
    effectiveOrigin,
    effectiveDest,
    cleanAirline,
    cleanFlightNum,
    payload: {
      searchMode: effectiveSearchModeVal,
      tripType: isRoundTrip ? ('round_trip' as const) : ('one_way' as const),
      origin: effectiveOrigin,
      destination: effectiveDest,
      airline: cleanAirline,
      bookingAirline: cleanBookingAirline || cleanAirline || null,
      flightNumber: cleanFlightNum,
      legs: serializedLegs,
      returnAirline: cleanReturnAirline,
      returnFlightNumber: cleanReturnFlightNum,
      returnLegs: serializedReturnLegs,
      returnOrigin: isRoundTrip ? formData.returnOrigin.trim().toUpperCase() || null : null,
      returnDestination: isRoundTrip ? formData.returnDestination.trim().toUpperCase() || null : null,
      includedAirlines: formData.includedAirlines ? formData.includedAirlines.trim().toUpperCase() : null,
      excludedAirlines: formData.excludedAirlines ? formData.excludedAirlines.trim().toUpperCase() : null,
      departureDate: formData.departureDate,
      departureFlexDays:
        !isRoundTrip && effectiveSearchModeVal === 'Route' ? formData.departureFlexDays : 0,
      departureFlexDirection:
        !isRoundTrip && effectiveSearchModeVal === 'Route' && formData.departureFlexDays > 0
          ? formData.departureFlexDirection
          : ('both' as const),
      departureTime: formData.departureTime ? formData.departureTime.trim() : null,
      arrivalTime: formData.arrivalTime ? formData.arrivalTime.trim() : null,
      arrivalDayOffset: formData.arrivalTime ? (formData.arrivalDayOffset || 0) : 0,
      returnDate: isRoundTrip ? formData.returnDate.trim() || null : null,
      returnDepartureTime:
        isRoundTrip && formData.returnDepartureTime ? formData.returnDepartureTime.trim() : null,
      returnArrivalTime:
        isRoundTrip && formData.returnArrivalTime ? formData.returnArrivalTime.trim() : null,
      returnArrivalDayOffset:
        isRoundTrip && formData.returnArrivalTime ? formData.returnArrivalDayOffset || 0 : 0,
      bookingDate: formData.trackingType === 'flight_booked' ? formData.bookingDate : null,
      isManual: isPointsFlight || formData.isManual ? 1 : 0,
      fareTier: formData.fareTier,
      cabinClass: formData.cabinClass,
      passengers: formData.passengers,
      carryOnBags: formData.carryOnBags,
      checkedBags: formData.checkedBags,
      estimateStandardWithBag: formData.estimateStandardWithBag ? 1 : 0,
      baselinePrice: parsedBaseline,
      purchasePrice: parsedPurchase,
      nonFareExtrasAmount: parsedNonFareExtras,
      currency: formData.currency || defaultSettings?.currency || 'USD',
      taxesAmount: normalizedTaxesAmount,
      taxesCurrency: normalizedTaxesCurrency,
      minDropDollar: formData.minDropDollar ? parseFloat(formData.minDropDollar) : null,
      minDropPercent: formData.minDropPercent ? parseFloat(formData.minDropPercent) : null,
      pnr: formData.pnr ? formData.pnr.trim().toUpperCase() : null,
      operatingPnr:
        serializedLegs || serializedReturnLegs
          ? deriveOperatingPnrFromLegs(
              serializedLegs ? parseFlightLegs(serializedLegs) : [],
              serializedReturnLegs ? parseFlightLegs(serializedReturnLegs) : [],
              formData.pnr
            )
          : formData.operatingPnr
          ? formData.operatingPnr.trim().toUpperCase()
          : null,
      notes: formData.notes ? formData.notes.trim() : null,
      status: formData.trackingType === 'flight_booked' ? 'Booked' : 'Watching',
      isPaused: isAutomatedDisabled ? 1 : 0,
      disableNotifications: isPointsFlight || formData.isManual || formData.disableNotifications ? 1 : 0,
      scheduleOverride,
      earliestDeparture: formData.earliestDeparture ? formData.earliestDeparture.trim() : null,
      latestDeparture: formData.latestDeparture ? formData.latestDeparture.trim() : null,
      noRedeye: formData.noRedeye ? 1 : 0,
      maxStops: formData.maxStops !== null && formData.maxStops !== undefined ? formData.maxStops : null,
      priceTrackingDirection:
        formData.trackingType === 'flight_booked' ? 'drop' : formData.priceTrackingDirection,
      minIncreaseDollar: formData.minIncreaseDollar ? parseFloat(formData.minIncreaseDollar) : null,
      minIncreasePercent: formData.minIncreasePercent ? parseFloat(formData.minIncreasePercent) : null,
      monitorRouteAlternatives:
        effectiveSearchModeVal === 'FlightNumber' && !isAutomatedDisabled
          ? formData.monitorRouteAlternatives
            ? 1
            : 0
          : 0,
      maxLayoverMinutes:
        formData.maxLayoverMinutes !== null && formData.maxLayoverMinutes !== undefined
          ? formData.maxLayoverMinutes
          : null,
      excludedConnectingAirports: formData.excludedConnectingAirports
        ? formData.excludedConnectingAirports.trim().toUpperCase()
        : null,
      maxTotalDurationMinutes:
        formData.maxTotalDurationMinutes !== null && formData.maxTotalDurationMinutes !== undefined
          ? formData.maxTotalDurationMinutes
          : null,
    },
  };
}