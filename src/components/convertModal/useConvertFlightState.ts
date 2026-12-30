'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { Flight, RouteItinerary, Settings, TrackedFlightLeg } from '@/types';
import { isPointsCurrency } from '@/utils/format';
import { parsePointsCurrencies } from '@/utils/flightHelpers';
import { isValidAirlineCode, resolveCarrierInput } from '@/utils/airline';
import { getTodayDateString } from '@/utils/date';
import { parseFlightLegs, serializeFlightLegs } from '@/utils/flightLegs';
import { expandFlexDateWindow, normalizeDepartureFlexDays } from '@/utils/flexDates';
import { findTrackedItinerary, getTrackedTarget } from '@/utils/trackedItinerary';
import { PurchaseInputScale, rescaleAmountInput } from '@/utils/purchaseMath';
import { readJsonResponse } from '@/utils/httpResponse';
import { hasUnsavedSnapshotChanges, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { normalizeLegsChain, createInitialConnectingLegs, appendConnectingLeg, patchConnectingLeg, removeConnectingLegAt } from '@/hooks/useConnectingLegs';
import { parseMonitoredCandidates, ConvertCandidateFlight } from './monitoredCandidates';
import { buildCandidateKey, toBlankReturnDetails, isRoundTripFlight, resolveInitialReturnDetails, toReturnDetails, validateConnectingLegs } from './convertFlightDetails';
import { buildStoredItinerary } from './storedItinerary';
import { useConvertReturnState } from './useConvertReturnState';
import type { ConvertPreselectedCandidate } from './ConvertFlightModal';

interface UseConvertFlightStateParams {
  isOpen: boolean;
  flight: Flight | null;
  settings?: Settings | null;
  initialTargetMode?: 'booked' | 'flight_watch';
  initialCandidate?: ConvertPreselectedCandidate | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function useConvertFlightState({
  isOpen,
  flight,
  settings,
  initialTargetMode = 'booked',
  initialCandidate = null,
  onClose,
  onSuccess,
}: UseConvertFlightStateParams) {
  const [targetMode, setTargetMode] = useState<'booked' | 'flight_watch'>(initialTargetMode);
  const [keepOriginalBaseline, setKeepOriginalBaseline] = useState(false);
  const [itineraryType, setItineraryType] = useState<'nonstop' | 'layover'>('nonstop');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [nonFareExtrasAmount, setNonFareExtrasAmount] = useState('');
  const [purchaseInputScale, setPurchaseInputScale] = useState<PurchaseInputScale>('per_person');
  const [isPricePrefilled, setIsPricePrefilled] = useState(false);
  const [departureDate, setDepartureDate] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [airline, setAirline] = useState('');
  const [draftAirline, setDraftAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [legs, setLegs] = useState<TrackedFlightLeg[]>([]);
  const [pnr, setPnr] = useState('');
  const [currency, setCurrency] = useState('');
  const [taxesAmount, setTaxesAmount] = useState('');
  const [pointsCurrencies, setPointsCurrencies] = useState<string[]>(() =>
    settings?.pointsCurrencies ? parsePointsCurrencies(settings.pointsCurrencies) : []
  );
  const [fiatCurrency, setFiatCurrency] = useState(() => settings?.currency || 'USD');
  const [timezone, setTimezone] = useState<string | undefined>(() => settings?.timezone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [monitorRouteAlternatives, setMonitorRouteAlternatives] = useState(true);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [includedAirlines, setIncludedAirlines] = useState('');
  const [excludedAirlines, setExcludedAirlines] = useState('');
  const [maxStops, setMaxStops] = useState<number | null>(null);
  const [earliestDeparture, setEarliestDeparture] = useState('');
  const [latestDeparture, setLatestDeparture] = useState('');
  const [noRedeye, setNoRedeye] = useState(false);
  const [maxLayoverMinutes, setMaxLayoverMinutes] = useState<number | null>(null);
  const [excludedConnectingAirports, setExcludedConnectingAirports] = useState('');
  const [maxTotalDurationMinutes, setMaxTotalDurationMinutes] = useState<number | null>(null);
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [cameFromPicker, setCameFromPicker] = useState(false);
  const [isManualEntry, setIsManualEntry] = useState(false);
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string | null>(null);
  const [selectedItinerary, setSelectedItinerary] = useState<RouteItinerary | null>(null);

  const returnState = useConvertReturnState(flight, () => setError(null));
  const { load: loadReturnDetails } = returnState;

  const prevIsOpenRef = useRef(false);
  const prevFlightIdRef = useRef<number | undefined>(undefined);
  const initialSnapshotRef = useRef('');

  const candidateFlights = useMemo(
    () => parseMonitoredCandidates(flight?.latestMetadata, flight?.ignoredItineraries, flight?.maxStops),
    [flight?.latestMetadata, flight?.ignoredItineraries, flight?.maxStops]
  );

  const flexDates = useMemo(() => {
    const flexDays = flight ? normalizeDepartureFlexDays(flight.departureFlexDays, flight) : 0;
    if (!flight || flexDays === 0) return [];
    return expandFlexDateWindow(flight.departureDate, flexDays, {
      direction: flight.departureFlexDirection,
      minDate: getTodayDateString(timezone),
    });
  }, [flight, timezone]);

  // Only a flexible-date watch can hold flights from more than one departure date
  const resolveDepartureDate = (candidateDate?: string) =>
    (flexDates.length > 0 && candidateDate) ||
    flight?.departureDate ||
    '';

  // The watched fare is always per person, while a booked price follows the chosen receipt scale
  const handleTargetModeChange = (nextMode: 'booked' | 'flight_watch') => {
    if (nextMode === targetMode) return;
    const scaleOf = (mode: 'booked' | 'flight_watch'): PurchaseInputScale =>
      mode === 'booked' ? purchaseInputScale : 'per_person';
    // Points paid is not a cash fare; blank uses the latest check
    setPurchasePrice(
      isPoints ? '' : rescaleAmountInput(purchasePrice, flight?.passengers, scaleOf(targetMode), scaleOf(nextMode))
    );
    setTargetMode(nextMode);
  };

  // A typed amount is what the receipt says, so only a pre-filled fare follows the scale
  const handlePurchaseInputScaleChange = (nextScale: PurchaseInputScale) => {
    if (isPricePrefilled) {
      setPurchasePrice(rescaleAmountInput(purchasePrice, flight?.passengers, purchaseInputScale, nextScale));
    }
    setPurchaseInputScale(nextScale);
  };

  const handlePurchasePriceChange = (value: string) => {
    setPurchasePrice(value);
    setIsPricePrefilled(false);
  };

  const handleCurrencyChange = (nextCurrency: string) => {
    const toPoints = isPointsCurrency(nextCurrency) || pointsCurrencies.includes(nextCurrency);
    if (toPoints) setNonFareExtrasAmount('');
    // A pre-filled cash fare is not a number of points
    if (toPoints !== isPoints && isPricePrefilled) setPurchasePrice('');
    setCurrency(nextCurrency);
  };

  const handleSelectCandidate = (c: ConvertCandidateFlight) => {
    setError(null);
    setStep('confirm');
    setCameFromPicker(true);
    if (c.key === selectedCandidateKey && !isManualEntry) return;

    const hasTypedReceipt = targetMode === 'booked' && !isPricePrefilled && purchasePrice.trim() !== '';
    if (!hasTypedReceipt) {
      const scale = targetMode === 'booked' ? purchaseInputScale : 'per_person';
      setPurchasePrice(isPoints ? '' : rescaleAmountInput(String(c.price), flight?.passengers, 'per_person', scale));
      setNonFareExtrasAmount('');
      setIsPricePrefilled(true);
    }
    setDepartureDate(resolveDepartureDate(c.departureDate));
    setDraftAirline('');
    setSelectedCandidateKey(c.key);
    setSelectedItinerary(c.itinerary);
    const returnDetails = toReturnDetails(c);
    loadReturnDetails(returnDetails);
    // Details the check did not include have to be typed in
    setIsManualEntry(!c.flightNumber || (isRoundTripFlight(flight) && !returnDetails.flightNumber));
    const hasLegs = Boolean(c.legs && c.legs.length >= 2);
    setItineraryType(hasLegs ? 'layover' : 'nonstop');
    setLegs(hasLegs ? normalizeLegsChain(c.legs!) : []);
    setAirline(c.airline);
    setFlightNumber(c.flightNumber || '');
  };

  const handleSelectCustom = () => {
    setError(null);
    setStep('confirm');
    setCameFromPicker(true);
    if (isManualEntry) return;
    setIsManualEntry(true);
    setSelectedCandidateKey(null);
    setSelectedItinerary(null);
    setDepartureDate(
      flexDates.length > 0 && !flexDates.includes(flight?.departureDate || '') ? flexDates[0] : flight?.departureDate || ''
    );
    loadReturnDetails(toBlankReturnDetails(flight));
    setItineraryType('nonstop');
    setLegs([]);
    setAirline('');
    setDraftAirline('');
    setFlightNumber('');
    if (isPricePrefilled) {
      setPurchasePrice('');
      setNonFareExtrasAmount('');
      setIsPricePrefilled(false);
    }
  };

  /** Back to the list, or straight to typing when the latest check has nothing to list. */
  const handleChangeFlight = () => {
    setError(null);
    if (candidateFlights.length > 0) setStep('pick');
    else setIsManualEntry(true);
  };

  const handleItineraryTypeChange = (nextType: 'nonstop' | 'layover') => {
    setError(null);
    if (nextType === 'layover') {
      if (legs.length >= 2) {
        setItineraryType('layover');
        return;
      }
      const carryAirline = resolveCarrierInput(airline, draftAirline);
      const initialLegs = createInitialConnectingLegs({
        airline: carryAirline,
        flightNumber,
        origin: origin || flight?.origin,
        destination: destination || flight?.destination,
      });
      setDraftAirline('');
      setLegs(initialLegs);
      setItineraryType('layover');
    } else {
      if (legs.length > 0) {
        setAirline(legs[0].airline || airline);
        setFlightNumber(legs[0].flightNumber || flightNumber);
      }
      setLegs([]);
      setItineraryType('nonstop');
    }
  };

  const handleUpdateLeg = (index: number, patch: Partial<TrackedFlightLeg>) => {
    setError(null);
    setLegs(prev => {
      const synced = patchConnectingLeg(prev, index, patch);
      if (synced[0]) {
        setAirline(synced[0].airline);
        setFlightNumber(synced[0].flightNumber);
      }
      return synced;
    });
  };

  const handleAddLeg = () => {
    setError(null);
    setLegs(prev => appendConnectingLeg(prev));
  };

  const handleRemoveLeg = (index: number) => {
    setError(null);
    setLegs(prev => {
      if (prev.length <= 2) {
        const first = prev[0];
        setAirline(first?.airline || airline);
        setFlightNumber(first?.flightNumber || flightNumber);
        setItineraryType('nonstop');
        return [];
      }
      return removeConnectingLegAt(prev, index);
    });
  };

  useEffect(() => {
    const isOpening = isOpen && !prevIsOpenRef.current;
    const isFlightChanged = isOpen && flight?.id !== prevFlightIdRef.current;

    if (isOpening || isFlightChanged) {
      if (flight) {
        const todayStr = getTodayDateString(timezone);
        const isManualOrPts = flight.isManual === 1 || isPointsCurrency(flight.currency);
        const resolvedMode = isManualOrPts ? 'booked' : initialTargetMode;
        setTargetMode(resolvedMode);
        setKeepOriginalBaseline(false);

        const pax = Math.max(1, flight.passengers ?? 1);
        const defaultScale: PurchaseInputScale =
          !isPointsCurrency(flight.currency) && pax > 1 ? 'group_total' : 'per_person';
        setPurchaseInputScale(defaultScale);
        setNonFareExtrasAmount('');
        const scaleMultiplier = resolvedMode === 'booked' && defaultScale === 'group_total' ? pax : 1;

        const existingLegs = parseFlightLegs(flight.legs);
        const isWatchedSpecificFlight =
          flight.searchMode === 'FlightNumber' &&
          (existingLegs.length >= 2 || Boolean(flight.airline && flight.flightNumber));

        let initItineraryType: 'nonstop' | 'layover' = 'nonstop';
        let initLegs: TrackedFlightLeg[] = [];
        let initAirline = '';
        let initFlightNumber = '';
        let initPurchasePrice = '';
        let initItinerary: RouteItinerary | null = null;
        const trackedTarget = getTrackedTarget(flight);
        const trackedItinerary =
          (trackedTarget && findTrackedItinerary(candidateFlights.map((c) => c.itinerary), trackedTarget)) ||
          buildStoredItinerary(flight);

        if (initialCandidate && initialCandidate.airline && initialCandidate.flightNumber) {
          const cleanCandCarrier = initialCandidate.airline.trim().toUpperCase();
          const cleanCandNum = initialCandidate.flightNumber.trim().replace(/\D/g, '');
          const candidateLegs = initialCandidate.legs ?? [];
          initItineraryType = candidateLegs.length >= 2 ? 'layover' : 'nonstop';
          initLegs = candidateLegs.length >= 2 ? normalizeLegsChain(candidateLegs) : [];
          initAirline = initLegs[0]?.airline || cleanCandCarrier;
          initFlightNumber = initLegs[0]?.flightNumber || cleanCandNum;
          initPurchasePrice =
            initialCandidate.price && initialCandidate.price > 0
              ? String(Math.round(initialCandidate.price * scaleMultiplier * 100) / 100)
              : '';
          const candidateKey = buildCandidateKey({ ...initialCandidate, airline: initAirline, flightNumber: initFlightNumber });
          const matchedCand = candidateFlights.find((c) => c.key === candidateKey);
          setSelectedCandidateKey(matchedCand?.key ?? null);
          initItinerary = initialCandidate.itinerary ?? matchedCand?.itinerary ?? null;
        } else if (existingLegs.length >= 2) {
          initItineraryType = 'layover';
          initLegs = normalizeLegsChain(existingLegs);
          initAirline = existingLegs[0].airline;
          initFlightNumber = existingLegs[0].flightNumber;
          initPurchasePrice =
            isWatchedSpecificFlight && flight.currentPrice > 0
              ? String(Math.round(flight.currentPrice * scaleMultiplier * 100) / 100)
              : '';
          initItinerary = trackedItinerary;
          setSelectedCandidateKey(null);
        } else if (isWatchedSpecificFlight) {
          initItineraryType = 'nonstop';
          initLegs = [];
          initAirline = (flight.airline || '').trim().toUpperCase();
          initFlightNumber = (flight.flightNumber || '').trim();
          initPurchasePrice =
            isWatchedSpecificFlight && flight.currentPrice > 0
              ? String(Math.round(flight.currentPrice * scaleMultiplier * 100) / 100)
              : '';
          initItinerary = trackedItinerary;
          setSelectedCandidateKey(null);
        } else {
          setSelectedCandidateKey(null);
        }

        const initDepartureDate = resolveDepartureDate(initialCandidate?.departureDate);
        const initBookingDate = flight.bookingDate || todayStr;
        const initPnr = flight.pnr || '';
        const initCurrency = flight.currency || fiatCurrency || 'USD';
        const initTaxesAmount =
          flight.taxesAmount !== null && flight.taxesAmount !== undefined && flight.taxesAmount > 0
            ? String(flight.taxesAmount)
            : '';
        const initOrigin = flight.origin || '';
        const initDestination = flight.destination || '';
        const initIncludedAirlines = flight.includedAirlines || '';
        const initExcludedAirlines = flight.excludedAirlines || '';
        const initMaxStops =
          flight.maxStops !== undefined && flight.maxStops !== null ? flight.maxStops : null;
        const initEarliestDeparture = flight.earliestDeparture || '';
        const initLatestDeparture = flight.latestDeparture || '';
        const initNoRedeye = flight.noRedeye === 1;
        const initMaxLayoverMinutes =
          flight.maxLayoverMinutes !== undefined && flight.maxLayoverMinutes !== null
            ? flight.maxLayoverMinutes
            : null;
        const initExcludedConnectingAirports = flight.excludedConnectingAirports || '';
        const initMaxTotalDurationMinutes =
          flight.maxTotalDurationMinutes !== undefined && flight.maxTotalDurationMinutes !== null
            ? flight.maxTotalDurationMinutes
            : null;

        const initReturnDetails = resolveInitialReturnDetails(flight, initialCandidate);
        loadReturnDetails(initReturnDetails);
        const isFlightKnown =
          Boolean(initItinerary && initFlightNumber) &&
          (!isRoundTripFlight(flight) || Boolean(initReturnDetails.flightNumber));
        setSelectedItinerary(initItinerary);
        setCameFromPicker(false);
        setStep(initFlightNumber || candidateFlights.length === 0 ? 'confirm' : 'pick');
        setIsManualEntry(!isFlightKnown && (Boolean(initFlightNumber) || candidateFlights.length === 0));
        setItineraryType(initItineraryType);
        setLegs(initLegs);
        setAirline(initAirline);
        setFlightNumber(initFlightNumber);
        setPurchasePrice(initPurchasePrice);
        setIsPricePrefilled(initPurchasePrice !== '');
        setDepartureDate(initDepartureDate);
        setDraftAirline('');
        setBookingDate(initBookingDate);
        setPnr(initPnr);
        setCurrency(initCurrency);
        setTaxesAmount(initTaxesAmount);

        setMonitorRouteAlternatives(true);
        setOrigin(initOrigin);
        setDestination(initDestination);
        setIncludedAirlines(initIncludedAirlines);
        setExcludedAirlines(initExcludedAirlines);
        setMaxStops(initMaxStops);
        setEarliestDeparture(initEarliestDeparture);
        setLatestDeparture(initLatestDeparture);
        setNoRedeye(initNoRedeye);
        setMaxLayoverMinutes(initMaxLayoverMinutes);
        setExcludedConnectingAirports(initExcludedConnectingAirports);
        setMaxTotalDurationMinutes(initMaxTotalDurationMinutes);
        setError(null);

        initialSnapshotRef.current = JSON.stringify({
          targetMode: resolvedMode,
          keepOriginalBaseline: false,
          itineraryType: initItineraryType,
          purchasePrice: initPurchasePrice,
          nonFareExtrasAmount: '',
          purchaseInputScale: defaultScale,
          departureDate: initDepartureDate,
          bookingDate: initBookingDate,
          airline: initAirline,
          flightNumber: initFlightNumber,
          legs: initLegs,
          returnDetails: initReturnDetails,
          pnr: initPnr,
          currency: initCurrency,
          taxesAmount: initTaxesAmount,
          monitorRouteAlternatives: true,
          origin: initOrigin,
          destination: initDestination,
          includedAirlines: initIncludedAirlines,
          excludedAirlines: initExcludedAirlines,
          maxStops: initMaxStops,
          earliestDeparture: initEarliestDeparture,
          latestDeparture: initLatestDeparture,
          noRedeye: initNoRedeye,
          maxLayoverMinutes: initMaxLayoverMinutes,
          excludedConnectingAirports: initExcludedConnectingAirports,
          maxTotalDurationMinutes: initMaxTotalDurationMinutes,
        });
      }
    }

    prevIsOpenRef.current = isOpen;
    prevFlightIdRef.current = flight?.id;
  }, [isOpen, flight, timezone, fiatCurrency, initialTargetMode, initialCandidate, candidateFlights, loadReturnDetails]);

  useEffect(() => {
    if (settings) {
      if (settings.currency) setFiatCurrency(settings.currency);
      if (settings.timezone) {
        setTimezone(settings.timezone);
        setBookingDate(prev => prev || getTodayDateString(settings.timezone));
      }
      setPointsCurrencies(parsePointsCurrencies(settings.pointsCurrencies));
      return;
    }
    if (isOpen) {
      fetch('/api/settings')
        .then(res => res.json())
        .then(data => {
          if (data.currency) setFiatCurrency(data.currency);
          if (data.timezone) {
            setTimezone(data.timezone);
            setBookingDate(prev => prev || getTodayDateString(data.timezone));
          }
          if (data.pointsCurrencies) {
            setPointsCurrencies(parsePointsCurrencies(data.pointsCurrencies));
          }
        })
        .catch(() => {});
    }
  }, [isOpen, settings]);

  const isPoints = pointsCurrencies.includes(currency) || isPointsCurrency(currency);
  const todayStr = getTodayDateString(timezone);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        targetMode,
        keepOriginalBaseline,
        itineraryType,
        purchasePrice,
        nonFareExtrasAmount,
        purchaseInputScale,
        departureDate,
        bookingDate,
        airline,
        flightNumber,
        legs,
        returnDetails: returnState.details,
        pnr,
        currency,
        taxesAmount,
        monitorRouteAlternatives,
        origin,
        destination,
        includedAirlines,
        excludedAirlines,
        maxStops,
        earliestDeparture,
        latestDeparture,
        noRedeye,
        maxLayoverMinutes,
        excludedConnectingAirports,
        maxTotalDurationMinutes,
      }),
    [
      targetMode,
      keepOriginalBaseline,
      itineraryType,
      purchasePrice,
      nonFareExtrasAmount,
      purchaseInputScale,
      departureDate,
      bookingDate,
      airline,
      flightNumber,
      legs,
      returnState.details,
      pnr,
      currency,
      taxesAmount,
      monitorRouteAlternatives,
      origin,
      destination,
      includedAirlines,
      excludedAirlines,
      maxStops,
      earliestDeparture,
      latestDeparture,
      noRedeye,
      maxLayoverMinutes,
      excludedConnectingAirports,
      maxTotalDurationMinutes,
    ]
  );

  const isDirty = useMemo(
    () => hasUnsavedSnapshotChanges(isOpen, initialSnapshotRef.current, currentSnapshot, [draftAirline, returnState.draftAirline]),
    [isOpen, currentSnapshot, draftAirline, returnState.draftAirline]
  );

  const {
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
  } = useUnsavedChangesGuard({
    isOpen,
    isDirty,
    onClose,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flight) return;
    setLoading(true);
    setError(null);

    const isBookedMode = targetMode === 'booked';
    const rawPriceNum = purchasePrice.trim() !== '' ? parseFloat(purchasePrice) : NaN;

    if (isBookedMode && (isNaN(rawPriceNum) || rawPriceNum <= 0)) {
      setError('Please enter a valid purchase price.');
      setLoading(false);
      return;
    }

    const rawExtrasNum =
      isBookedMode && !isPoints && nonFareExtrasAmount.trim() !== ''
        ? parseFloat(nonFareExtrasAmount)
        : null;
    if (rawExtrasNum !== null) {
      if (isNaN(rawExtrasNum) || rawExtrasNum < 0) {
        setError('Non-fare extras must be zero or a positive amount.');
        setLoading(false);
        return;
      }
      if (rawExtrasNum >= rawPriceNum) {
        setError('Non-fare extras must be less than total amount paid so tracked base airfare remains greater than zero.');
        setLoading(false);
        return;
      }
    }

    if (!isBookedMode && purchasePrice.trim() !== '' && (isNaN(rawPriceNum) || rawPriceNum <= 0)) {
      setError('Observed fare must be greater than zero (or left blank to use the latest check).');
      setLoading(false);
      return;
    }

    if (isBookedMode && bookingDate && bookingDate > todayStr) {
      setError('Booking date cannot be in the future.');
      setLoading(false);
      return;
    }

    const rawTaxes = isBookedMode && isPoints && taxesAmount.trim() !== '' ? parseFloat(taxesAmount) : null;
    if (rawTaxes !== null && (isNaN(rawTaxes) || rawTaxes < 0)) {
      setError('Taxes & fees must be zero or a positive amount.');
      setLoading(false);
      return;
    }
    const normalizedTaxesAmount = rawTaxes !== null && rawTaxes > 0 ? rawTaxes : null;
    const normalizedTaxesCurrency = normalizedTaxesAmount ? fiatCurrency : null;

    const isLayoverMode = itineraryType === 'layover' && legs.length >= 2;
    const resolvedAirline = resolveCarrierInput(airline, draftAirline);

    if (isLayoverMode) {
      const legsError = validateConnectingLegs(legs);
      if (legsError) {
        setError(legsError);
        setLoading(false);
        return;
      }
    } else {
      if (!resolvedAirline) {
        setError('Please enter the airline carrier code.');
        setLoading(false);
        return;
      }
      if (!isValidAirlineCode(resolvedAirline)) {
        setError("Carrier must be a valid 2-character IATA airline code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'.");
        setLoading(false);
        return;
      }
      if (!flightNumber.trim() || !/^\d+$/.test(flightNumber.trim())) {
        setError('Flight number is required.');
        setLoading(false);
        return;
      }
    }

    const convertedRoute = {
      origin: origin.trim().toUpperCase(),
      destination: destination.trim().toUpperCase(),
      isManualEntry,
      monitorsAlternatives: monitorRouteAlternatives && !isPoints,
    };
    const returnError = returnState.validate(convertedRoute);
    if (returnError) {
      setError(returnError);
      setLoading(false);
      return;
    }

    // A round trip's return may use another airport of the same city, so keep the full route scope
    const keepsRouteScope = returnState.isRoundTrip && monitorRouteAlternatives && !isPoints;
    const serializedLegs = isLayoverMode ? serializeFlightLegs(legs) : null;
    const payloadAirline = isLayoverMode ? legs[0].airline.trim().toUpperCase() : resolvedAirline;
    const payloadFlightNumber = isLayoverMode
      ? legs[0].flightNumber.trim()
      : flightNumber.trim();
    const payloadOrigin = isLayoverMode && !keepsRouteScope
      ? legs[0].origin
      : origin.trim().toUpperCase();
    const payloadDestination = isLayoverMode && !keepsRouteScope
      ? legs[legs.length - 1].destination
      : destination.trim().toUpperCase();

    try {
      const res = await fetch(`/api/flights/${flight.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetMode,
          departureDate: departureDate || null,
          ...(isBookedMode
            ? {
                ...(isPoints
                  ? { purchasePrice: rawPriceNum }
                  : {
                      totalPaid: rawPriceNum,
                      nonFareExtrasAmount:
                        rawExtrasNum !== null && rawExtrasNum > 0 ? rawExtrasNum : null,
                      purchaseInputScale:
                        (flight.passengers ?? 1) > 1 ? purchaseInputScale : 'per_person',
                    }),
                bookingDate: bookingDate || todayStr,
                pnr: pnr.trim().toUpperCase() || null,
                taxesAmount: normalizedTaxesAmount,
                taxesCurrency: normalizedTaxesCurrency,
              }
            : {
                observedPrice: !isNaN(rawPriceNum) && rawPriceNum > 0 ? rawPriceNum : null,
                keepOriginalBaseline,
              }),
          airline: payloadAirline,
          flightNumber: payloadFlightNumber,
          legs: serializedLegs,
          ...returnState.buildPayload(convertedRoute),
          currency: isBookedMode ? currency || fiatCurrency : flight.currency || fiatCurrency,
          monitorRouteAlternatives: isPoints ? 0 : (monitorRouteAlternatives ? 1 : 0),
          origin: payloadOrigin,
          destination: payloadDestination,
          includedAirlines: includedAirlines ? includedAirlines.trim().toUpperCase() : null,
          excludedAirlines: excludedAirlines ? excludedAirlines.trim().toUpperCase() : null,
          maxStops: maxStops !== null && maxStops !== undefined ? maxStops : null,
          earliestDeparture: earliestDeparture ? earliestDeparture.trim() : null,
          latestDeparture: latestDeparture ? latestDeparture.trim() : null,
          noRedeye: noRedeye ? 1 : 0,
          maxLayoverMinutes:
            maxLayoverMinutes !== null && maxLayoverMinutes !== undefined
              ? maxLayoverMinutes
              : null,
          excludedConnectingAirports: excludedConnectingAirports
            ? excludedConnectingAirports.trim().toUpperCase()
            : null,
          maxTotalDurationMinutes:
            maxTotalDurationMinutes !== null && maxTotalDurationMinutes !== undefined
              ? maxTotalDurationMinutes
              : null,
        }),
      });

      const parsed = await readJsonResponse(res, 'Failed to convert flight');
      if (!parsed.ok) {
        throw new Error(parsed.errorMessage || 'Failed to convert flight');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error converting flight');
    } finally {
      setLoading(false);
    }
  };

  return {
    targetMode,
    setTargetMode: handleTargetModeChange,
    departureDate,
    setDepartureDate,
    flexDates,
    step,
    cameFromPicker,
    isManualEntry,
    selectedItinerary,
    handleChangeFlight,
    keepOriginalBaseline,
    setKeepOriginalBaseline,
    itineraryType,
    purchasePrice,
    setPurchasePrice: handlePurchasePriceChange,
    nonFareExtrasAmount,
    setNonFareExtrasAmount,
    purchaseInputScale,
    setPurchaseInputScale: handlePurchaseInputScaleChange,
    bookingDate,
    setBookingDate,
    airline,
    setAirline,
    setDraftAirline,
    flightNumber,
    setFlightNumber,
    legs,
    returnState,
    pnr,
    setPnr,
    currency,
    setCurrency: handleCurrencyChange,
    taxesAmount,
    setTaxesAmount,
    pointsCurrencies,
    fiatCurrency,
    loading,
    error,
    isPoints,
    todayStr,
    monitorRouteAlternatives,
    setMonitorRouteAlternatives,
    origin,
    setOrigin,
    destination,
    setDestination,
    includedAirlines,
    setIncludedAirlines,
    excludedAirlines,
    setExcludedAirlines,
    maxStops,
    setMaxStops,
    earliestDeparture,
    setEarliestDeparture,
    latestDeparture,
    setLatestDeparture,
    noRedeye,
    setNoRedeye,
    maxLayoverMinutes,
    setMaxLayoverMinutes,
    excludedConnectingAirports,
    setExcludedConnectingAirports,
    maxTotalDurationMinutes,
    setMaxTotalDurationMinutes,
    selectedCandidateKey,
    candidateFlights,
    handleSelectCandidate,
    handleSelectCustom,
    handleItineraryTypeChange,
    handleUpdateLeg,
    handleAddLeg,
    handleRemoveLeg,
    isDirty,
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
    handleSubmit,
  };
}

export type ConvertFlightState = ReturnType<typeof useConvertFlightState>;
