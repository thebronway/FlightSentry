'use client';

import { useEffect, useState, useMemo, useRef, FormEvent } from 'react';
import { CabinClass, InboxEmailEventType, InboxEmailItem, FareTier, TrackedFlightLeg } from '@/types';
import { isPointsCurrency } from '@/utils/format';
import { isValidAirlineCode } from '@/utils/airline';
import { deriveOperatingPnrFromLegs, parseFlightLegs } from '@/utils/flightLegs';
import { getReturnAirportIssue, getReturnLegAirports, normalizeReturnAirports } from '@/utils/returnAirports';
import { readJsonResponse } from '@/utils/httpResponse';
import { notifySearchFinished, notifySearchStarted } from '@/utils/searchEvents';
import { hasUnsavedSnapshotChanges, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { appendConnectingLeg, createInitialConnectingLegs, patchConnectingLeg, removeConnectingLegAt } from '@/hooks/useConnectingLegs';

interface UseInboxEmailEditStateParams {
  isOpen: boolean;
  item: InboxEmailItem | null;
  pointsCurrencies: string[];
  defaultFiatCurrency: string;
  defaultPassengers: number;
  onClose: () => void;
  onApplied: (emailId: number) => void;
}

export function useInboxEmailEditState({
  isOpen,
  item,
  pointsCurrencies,
  defaultFiatCurrency,
  defaultPassengers,
  onClose,
  onApplied,
}: UseInboxEmailEditStateParams) {
  const [eventType, setEventType] = useState<InboxEmailEventType>('new_booking');
  const [matchedFlightId, setMatchedFlightId] = useState<string>('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [airline, setAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [tripType, setTripType] = useState<'one_way' | 'round_trip'>('one_way');
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [returnDepartureTime, setReturnDepartureTime] = useState('');
  const [returnArrivalTime, setReturnArrivalTime] = useState('');
  const [legs, setLegs] = useState<TrackedFlightLeg[]>([]);
  const [returnAirline, setReturnAirline] = useState('');
  const [returnFlightNumber, setReturnFlightNumber] = useState('');
  const [returnLegs, setReturnLegs] = useState<TrackedFlightLeg[]>([]);
  const [returnOrigin, setReturnOrigin] = useState('');
  const [returnDestination, setReturnDestination] = useState('');
  const [pnr, setPnr] = useState('');
  const [operatingPnr, setOperatingPnr] = useState('');
  const [isPoints, setIsPoints] = useState(false);
  const [price, setPrice] = useState('');
  const [nonFareExtrasAmount, setNonFareExtrasAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [taxesAmount, setTaxesAmount] = useState('');
  const [passengers, setPassengers] = useState(1);
  const [cabinClass, setCabinClass] = useState<CabinClass>('economy');
  const [fareTier, setFareTier] = useState<FareTier>('Standard');

  const [detectingRoute, setDetectingRoute] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialSnapshotRef = useRef('');

  useEffect(() => {
    if (!isOpen || !item) return;
    setError(null);

    const initMatchedFlightId = item.matchedFlightId ? String(item.matchedFlightId) : '';
    const initOrigin = item.origin || '';
    const initDestination = item.destination || '';
    const initAirline = item.airline || '';
    const initFlightNumber = item.flightNumber || '';
    const initTripType: 'one_way' | 'round_trip' =
      item.tripType === 'round_trip' && item.returnDate ? 'round_trip' : 'one_way';
    const initDepartureDate = item.departureDate || '';
    const initDepartureTime = item.departureTime || '';
    const initArrivalTime = item.arrivalTime || '';
    const initReturnDate = item.returnDate || '';
    const initReturnDepartureTime = item.returnDepartureTime || '';
    const initReturnArrivalTime = item.returnArrivalTime || '';
    const initLegs = parseFlightLegs(item.legs);
    const initReturnAirline = item.returnAirline || '';
    const initReturnFlightNumber = item.returnFlightNumber || '';
    const initReturnLegs = parseFlightLegs(item.returnLegs);
    const initReturnOrigin = item.returnOrigin || '';
    const initReturnDestination = item.returnDestination || '';
    const initPnr = item.pnr || '';
    const initOperatingPnr = item.operatingPnr || '';
    const cleanInitOpPnr = initOperatingPnr.trim().toUpperCase();
    if (
      cleanInitOpPnr &&
      cleanInitOpPnr !== initPnr.trim().toUpperCase() &&
      (initLegs.length >= 2 || initReturnLegs.length >= 2) &&
      ![...initLegs, ...initReturnLegs].some((l) => Boolean(l.pnr))
    ) {
      if (initLegs.length >= 2) {
        initLegs[0] = { ...initLegs[0], pnr: cleanInitOpPnr };
      } else if (initReturnLegs.length >= 2) {
        initReturnLegs[0] = { ...initReturnLegs[0], pnr: cleanInitOpPnr };
      }
    }
    const itemIsPoints = Boolean(
      item.isPoints === 1 ||
        isPointsCurrency(item.currency) ||
        (item.currency && pointsCurrencies.includes(item.currency))
    );
    const initPrice = item.price !== null && item.price !== undefined ? String(item.price) : '';
    const initNonFareExtras =
      !itemIsPoints && item.nonFareExtrasAmount !== null && item.nonFareExtrasAmount !== undefined && item.nonFareExtrasAmount > 0
        ? String(item.nonFareExtrasAmount)
        : '';
    const initCurrency = itemIsPoints
      ? item.currency || 'PTS'
      : item.currency || defaultFiatCurrency || 'USD';
    const initTaxesAmount =
      item.taxesAmount !== null && item.taxesAmount !== undefined ? String(item.taxesAmount) : '';
    const initCabinClass: CabinClass = item.cabinClass || 'economy';
    const initFareTier: FareTier = item.fareTier || 'Standard';

    setEventType(item.eventType);
    setMatchedFlightId(initMatchedFlightId);
    setOrigin(initOrigin);
    setDestination(initDestination);
    setAirline(initAirline);
    setFlightNumber(initFlightNumber);
    setTripType(initTripType);
    setDepartureDate(initDepartureDate);
    setDepartureTime(initDepartureTime);
    setArrivalTime(initArrivalTime);
    setReturnDate(initReturnDate);
    setReturnDepartureTime(initReturnDepartureTime);
    setReturnArrivalTime(initReturnArrivalTime);
    setLegs(initLegs);
    setReturnAirline(initReturnAirline);
    setReturnFlightNumber(initReturnFlightNumber);
    setReturnLegs(initReturnLegs);
    setReturnOrigin(initReturnOrigin);
    setReturnDestination(initReturnDestination);
    setPnr(initPnr);
    setOperatingPnr(initOperatingPnr);
    setIsPoints(itemIsPoints);
    setPrice(initPrice);
    setNonFareExtrasAmount(initNonFareExtras);
    setCurrency(initCurrency);
    setTaxesAmount(initTaxesAmount);
    setPassengers(defaultPassengers);
    setCabinClass(initCabinClass);
    setFareTier(initFareTier);

    initialSnapshotRef.current = JSON.stringify({
      eventType: item.eventType,
      matchedFlightId: initMatchedFlightId,
      origin: initOrigin,
      destination: initDestination,
      airline: initAirline,
      flightNumber: initFlightNumber,
      tripType: initTripType,
      departureDate: initDepartureDate,
      departureTime: initDepartureTime,
      arrivalTime: initArrivalTime,
      returnDate: initReturnDate,
      returnDepartureTime: initReturnDepartureTime,
      returnArrivalTime: initReturnArrivalTime,
      legs: initLegs,
      returnAirline: initReturnAirline,
      returnFlightNumber: initReturnFlightNumber,
      returnLegs: initReturnLegs,
      returnOrigin: initReturnOrigin,
      returnDestination: initReturnDestination,
      pnr: initPnr,
      operatingPnr: initOperatingPnr,
      isPoints: itemIsPoints,
      price: initPrice,
      nonFareExtrasAmount: initNonFareExtras,
      currency: initCurrency,
      taxesAmount: initTaxesAmount,
      passengers: defaultPassengers,
      cabinClass: initCabinClass,
      fareTier: initFareTier,
    });
  }, [isOpen, item, pointsCurrencies, defaultFiatCurrency, defaultPassengers]);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        eventType,
        matchedFlightId,
        origin,
        destination,
        airline,
        flightNumber,
        tripType,
        departureDate,
        departureTime,
        arrivalTime,
        returnDate,
        returnDepartureTime,
        returnArrivalTime,
        legs,
        returnAirline,
        returnFlightNumber,
        returnLegs,
        returnOrigin,
        returnDestination,
        pnr,
        operatingPnr,
        isPoints,
        price,
        nonFareExtrasAmount,
        currency,
        taxesAmount,
        passengers,
        cabinClass,
        fareTier,
      }),
    [
      eventType,
      matchedFlightId,
      origin,
      destination,
      airline,
      flightNumber,
      tripType,
      departureDate,
      departureTime,
      arrivalTime,
      returnDate,
      returnDepartureTime,
      returnArrivalTime,
      legs,
      returnAirline,
      returnFlightNumber,
      returnLegs,
      returnOrigin,
      returnDestination,
      pnr,
      operatingPnr,
      isPoints,
      price,
      nonFareExtrasAmount,
      currency,
      taxesAmount,
      passengers,
      cabinClass,
      fareTier,
    ]
  );

  const isDirty = useMemo(
    () => hasUnsavedSnapshotChanges(isOpen, initialSnapshotRef.current, currentSnapshot),
    [isOpen, currentSnapshot]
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

  const syncOutboundFromLegs = (nextLegs: TrackedFlightLeg[]) => {
    setLegs(nextLegs);
    if (nextLegs.length >= 2) {
      if (nextLegs[0].airline) setAirline(nextLegs[0].airline);
      if (nextLegs[0].flightNumber) setFlightNumber(nextLegs[0].flightNumber);
      if (nextLegs[0].origin) setOrigin(nextLegs[0].origin);
      if (nextLegs[nextLegs.length - 1].destination) {
        setDestination(nextLegs[nextLegs.length - 1].destination);
      }
    }
  };

  const handleItineraryTypeChange = (nextType: 'nonstop' | 'layover') => {
    if (nextType === 'layover') {
      if (legs.length >= 2) return;
      const seededLegs = createInitialConnectingLegs({
        airline,
        flightNumber,
        origin,
        destination,
      });
      const cleanOp = operatingPnr.trim().toUpperCase();
      if (cleanOp && cleanOp !== pnr.trim().toUpperCase()) {
        seededLegs[0] = { ...seededLegs[0], pnr: cleanOp };
      }
      syncOutboundFromLegs(seededLegs);
    } else {
      if (legs.length > 0) {
        setAirline(legs[0].airline || airline);
        setFlightNumber(legs[0].flightNumber || flightNumber);
        setOrigin(legs[0].origin || origin);
        setDestination(legs[legs.length - 1].destination || destination);
        const derivedOp = deriveOperatingPnrFromLegs(legs, returnLegs, pnr);
        if (derivedOp) setOperatingPnr(derivedOp);
      }
      setLegs([]);
    }
  };

  const handleAddLeg = () => syncOutboundFromLegs(appendConnectingLeg(legs));
  const handleUpdateLeg = (index: number, patch: Partial<TrackedFlightLeg>) =>
    syncOutboundFromLegs(patchConnectingLeg(legs, index, patch));
  const handleRemoveLeg = (index: number) => {
    if (legs.length <= 2) {
      handleItineraryTypeChange('nonstop');
      return;
    }
    syncOutboundFromLegs(removeConnectingLegAt(legs, index));
  };

  const syncReturnFromLegs = (nextLegs: TrackedFlightLeg[]) => {
    setReturnLegs(nextLegs);
    if (nextLegs.length >= 2) {
      if (nextLegs[0].airline) setReturnAirline(nextLegs[0].airline);
      if (nextLegs[0].flightNumber) setReturnFlightNumber(nextLegs[0].flightNumber);
    }
  };

  const handleReturnItineraryTypeChange = (nextType: 'nonstop' | 'layover') => {
    if (nextType === 'layover') {
      if (returnLegs.length >= 2) return;
      syncReturnFromLegs(
        createInitialConnectingLegs({
          airline: returnAirline || airline,
          flightNumber: returnFlightNumber,
          origin: returnOrigin || destination,
          destination: returnDestination || origin,
        })
      );
    } else {
      if (returnLegs.length > 0) {
        setReturnAirline(returnLegs[0].airline || returnAirline);
        setReturnFlightNumber(returnLegs[0].flightNumber || returnFlightNumber);
        const flown = getReturnLegAirports(returnLegs);
        const kept = normalizeReturnAirports({
          tripType: 'round_trip',
          origin,
          destination,
          returnOrigin: flown.origin,
          returnDestination: flown.destination,
        });
        setReturnOrigin(kept.returnOrigin ?? '');
        setReturnDestination(kept.returnDestination ?? '');
      }
      setReturnLegs([]);
    }
  };

  const handleAddReturnLeg = () => syncReturnFromLegs(appendConnectingLeg(returnLegs));
  const handleUpdateReturnLeg = (index: number, patch: Partial<TrackedFlightLeg>) =>
    syncReturnFromLegs(patchConnectingLeg(returnLegs, index, patch));
  const handleRemoveReturnLeg = (index: number) => {
    if (returnLegs.length <= 2) {
      handleReturnItineraryTypeChange('nonstop');
      return;
    }
    syncReturnFromLegs(removeConnectingLegAt(returnLegs, index));
  };

  const handlePaymentModeSwitch = (nextIsPoints: boolean) => {
    setIsPoints(nextIsPoints);
    if (nextIsPoints) {
      setNonFareExtrasAmount('');
      const nextCurr =
        isPointsCurrency(currency) || pointsCurrencies.includes(currency)
          ? currency
          : 'PTS';
      setCurrency(nextCurr);
    } else {
      setCurrency(defaultFiatCurrency || 'USD');
    }
  };

  const handleAutoDetectRoute = async () => {
    const cleanCarrier = airline.trim().toUpperCase();
    const cleanNum = flightNumber.trim().replace(/\D+/g, '');
    if (!isValidAirlineCode(cleanCarrier) || !cleanNum) {
      setError('Enter a valid 2-letter carrier code and flight number first to auto-detect the route.');
      return;
    }

    setDetectingRoute(true);
    setError(null);
    const searchToken = notifySearchStarted({
      searchKind: 'route_lookup',
      context: `${cleanCarrier} ${cleanNum} • Route Lookup`,
      flightNumber: `${cleanCarrier} ${cleanNum}`,
      providerLabel: 'Aviation Route DBs',
    });
    let detectOk = false;
    let detectErr: string | null = null;
    try {
      const res = await fetch('/api/flights/lookup-route', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Search-Token': searchToken,
        },
        body: JSON.stringify({
          airline: cleanCarrier,
          flightNumber: cleanNum,
          departureDate: departureDate || undefined,
        }),
      });
      const parsed = await readJsonResponse(
        res,
        `Could not auto-detect route for ${cleanCarrier} ${cleanNum}.`
      );
      if (parsed.ok && parsed.data?.success && parsed.data?.origin && parsed.data?.destination) {
        detectOk = true;
        setOrigin(parsed.data.origin);
        setDestination(parsed.data.destination);
      } else {
        detectErr =
          parsed.errorMessage || `Could not auto-detect route for ${cleanCarrier} ${cleanNum}.`;
        setError(detectErr);
      }
    } catch (err: any) {
      detectErr = err?.message || 'Route lookup failed';
      setError(detectErr);
    } finally {
      notifySearchFinished(searchToken, { ok: detectOk, errorMessage: detectErr });
      setDetectingRoute(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setSubmitting(true);
    setError(null);

    try {
      const parsedPrice = price.trim() !== '' ? Number(price) : null;
      const parsedExtras =
        !isPoints && nonFareExtrasAmount.trim() !== '' ? Number(nonFareExtrasAmount) : null;
      if (parsedExtras !== null) {
        if (Number.isNaN(parsedExtras) || parsedExtras < 0) {
          setError('Non-fare extras must be zero or a positive amount.');
          setSubmitting(false);
          return;
        }
        if (parsedPrice !== null && parsedExtras >= parsedPrice) {
          setError('Non-fare extras must be less than total amount paid so tracked base airfare stays greater than zero.');
          setSubmitting(false);
          return;
        }
      }
      const returnAirports = {
        returnOrigin: tripType === 'round_trip' ? returnOrigin.trim() || null : null,
        returnDestination: tripType === 'round_trip' ? returnDestination.trim() || null : null,
      };
      // Connecting return legs name their own airports
      const returnAirportIssue =
        eventType !== 'cancellation' && returnLegs.length < 2
          ? getReturnAirportIssue({ tripType, origin, destination, ...returnAirports }, { singleAirportOnly: true })
          : null;
      if (returnAirportIssue) {
        setError(`${returnAirportIssue.message}.`);
        setSubmitting(false);
        return;
      }
      const parsedTaxes = taxesAmount.trim() !== '' ? Number(taxesAmount) : null;
      const parsedFlightId = matchedFlightId.trim() !== '' ? Number(matchedFlightId) : null;
      const normalizedCurrency = isPoints
        ? currency.trim() || 'PTS'
        : currency.trim().toUpperCase() || defaultFiatCurrency || 'USD';
      const cleanPnr = pnr.trim().toUpperCase();
      const activeReturnLegs =
        tripType === 'round_trip' && returnLegs.length >= 2 ? returnLegs : [];
      const hasMultiLeg = legs.length >= 2 || activeReturnLegs.length >= 2;
      const effectiveOperatingPnr = hasMultiLeg
        ? deriveOperatingPnrFromLegs(
            legs.length >= 2 ? legs : [],
            activeReturnLegs,
            cleanPnr
          )
        : operatingPnr.trim().toUpperCase() || null;

      const res = await fetch(`/api/inbox/emails/${item.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType,
          matchedFlightId: parsedFlightId,
          ...(eventType === 'new_booking' && !parsedFlightId ? { passengers } : {}),
          origin: origin.trim().toUpperCase(),
          destination: destination.trim().toUpperCase(),
          airline: airline.trim().toUpperCase(),
          flightNumber: flightNumber.trim(),
          legs: legs.length >= 2 ? legs : null,
          tripType,
          departureDate: departureDate.trim(),
          departureTime: departureTime.trim(),
          arrivalTime: arrivalTime.trim(),
          returnDate: tripType === 'round_trip' ? returnDate.trim() : null,
          returnDepartureTime: tripType === 'round_trip' ? returnDepartureTime.trim() : null,
          returnArrivalTime: tripType === 'round_trip' ? returnArrivalTime.trim() : null,
          returnAirline: tripType === 'round_trip' ? returnAirline.trim().toUpperCase() : null,
          returnFlightNumber: tripType === 'round_trip' ? returnFlightNumber.trim() : null,
          returnLegs: activeReturnLegs.length >= 2 ? activeReturnLegs : null,
          ...returnAirports,
          pnr: cleanPnr,
          operatingPnr: effectiveOperatingPnr,
          isPoints: isPoints ? 1 : 0,
          price: parsedPrice,
          nonFareExtrasAmount:
            !isPoints && parsedExtras !== null && parsedExtras > 0 ? parsedExtras : null,
          currency: normalizedCurrency,
          taxesAmount: isPoints ? parsedTaxes : null,
          taxesCurrency: isPoints && parsedTaxes ? defaultFiatCurrency || 'USD' : null,
          cabinClass,
          fareTier,
        }),
      });

      const parsed = await readJsonResponse(res, 'Failed to apply edited email event');
      if (!parsed.ok) {
        setError(parsed.errorMessage || 'Failed to apply edited email event');
        return;
      }

      onApplied(item.id);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Network error applying email event');
    } finally {
      setSubmitting(false);
    }
  };

  return {
    eventType,
    setEventType,
    matchedFlightId,
    setMatchedFlightId,
    origin,
    setOrigin,
    destination,
    setDestination,
    airline,
    setAirline,
    flightNumber,
    setFlightNumber,
    tripType,
    setTripType,
    departureDate,
    setDepartureDate,
    departureTime,
    setDepartureTime,
    arrivalTime,
    setArrivalTime,
    returnDate,
    setReturnDate,
    returnDepartureTime,
    setReturnDepartureTime,
    returnArrivalTime,
    setReturnArrivalTime,
    legs,
    itineraryType: (legs.length >= 2 ? 'layover' : 'nonstop') as 'nonstop' | 'layover',
    handleItineraryTypeChange,
    handleAddLeg,
    handleUpdateLeg,
    handleRemoveLeg,
    returnAirline,
    setReturnAirline,
    returnFlightNumber,
    setReturnFlightNumber,
    returnLegs,
    returnOrigin,
    setReturnOrigin,
    returnDestination,
    setReturnDestination,
    returnItineraryType: (returnLegs.length >= 2 ? 'layover' : 'nonstop') as 'nonstop' | 'layover',
    handleReturnItineraryTypeChange,
    handleAddReturnLeg,
    handleUpdateReturnLeg,
    handleRemoveReturnLeg,
    pnr,
    setPnr,
    operatingPnr,
    setOperatingPnr,
    isPoints,
    price,
    setPrice,
    nonFareExtrasAmount,
    setNonFareExtrasAmount,
    currency,
    setCurrency,
    taxesAmount,
    setTaxesAmount,
    passengers,
    setPassengers,
    cabinClass,
    setCabinClass,
    fareTier,
    setFareTier,
    detectingRoute,
    submitting,
    error,
    handlePaymentModeSwitch,
    handleAutoDetectRoute,
    isDirty,
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
    handleSubmit,
  };
}