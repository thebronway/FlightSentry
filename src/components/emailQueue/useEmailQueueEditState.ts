'use client';

import { useEffect, useState, useMemo, useRef, FormEvent } from 'react';
import { CabinClass, EmailQueueEventType, EmailQueueItem, FareTier } from '@/types';
import { isPointsCurrency } from '@/utils/format';
import { isValidAirlineCode } from '@/utils/airline';
import { notifySearchFinished, notifySearchStarted } from '@/utils/searchEvents';
import { hasUnsavedSnapshotChanges, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';

interface UseEmailQueueEditStateParams {
  isOpen: boolean;
  item: EmailQueueItem | null;
  pointsCurrencies: string[];
  defaultFiatCurrency: string;
  onClose: () => void;
  onApplied: (queueItemId: number) => void;
}

export function useEmailQueueEditState({
  isOpen,
  item,
  pointsCurrencies,
  defaultFiatCurrency,
  onClose,
  onApplied,
}: UseEmailQueueEditStateParams) {
  const [eventType, setEventType] = useState<EmailQueueEventType>('new_booking');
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
  const [returnAirline, setReturnAirline] = useState('');
  const [returnFlightNumber, setReturnFlightNumber] = useState('');
  const [pnr, setPnr] = useState('');
  const [isPoints, setIsPoints] = useState(false);
  const [price, setPrice] = useState('');
  const [nonFareExtrasAmount, setNonFareExtrasAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [taxesAmount, setTaxesAmount] = useState('');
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
    const initReturnAirline = item.returnAirline || '';
    const initReturnFlightNumber = item.returnFlightNumber || '';
    const initPnr = item.pnr || '';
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
    setReturnAirline(initReturnAirline);
    setReturnFlightNumber(initReturnFlightNumber);
    setPnr(initPnr);
    setIsPoints(itemIsPoints);
    setPrice(initPrice);
    setNonFareExtrasAmount(initNonFareExtras);
    setCurrency(initCurrency);
    setTaxesAmount(initTaxesAmount);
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
      returnAirline: initReturnAirline,
      returnFlightNumber: initReturnFlightNumber,
      pnr: initPnr,
      isPoints: itemIsPoints,
      price: initPrice,
      nonFareExtrasAmount: initNonFareExtras,
      currency: initCurrency,
      taxesAmount: initTaxesAmount,
      cabinClass: initCabinClass,
      fareTier: initFareTier,
    });
  }, [isOpen, item, pointsCurrencies, defaultFiatCurrency]);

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
        returnAirline,
        returnFlightNumber,
        pnr,
        isPoints,
        price,
        nonFareExtrasAmount,
        currency,
        taxesAmount,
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
      returnAirline,
      returnFlightNumber,
      pnr,
      isPoints,
      price,
      nonFareExtrasAmount,
      currency,
      taxesAmount,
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
      const data = await res.json();
      if (res.ok && data.success && data.origin && data.destination) {
        detectOk = true;
        setOrigin(data.origin);
        setDestination(data.destination);
      } else {
        detectErr = data.error || `Could not auto-detect route for ${cleanCarrier} ${cleanNum}.`;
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
      const parsedTaxes = taxesAmount.trim() !== '' ? Number(taxesAmount) : null;
      const parsedFlightId = matchedFlightId.trim() !== '' ? Number(matchedFlightId) : null;
      const normalizedCurrency = isPoints
        ? currency.trim() || 'PTS'
        : currency.trim().toUpperCase() || defaultFiatCurrency || 'USD';

      const res = await fetch(`/api/email-queue/${item.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType,
          matchedFlightId: parsedFlightId,
          origin: origin.trim().toUpperCase(),
          destination: destination.trim().toUpperCase(),
          airline: airline.trim().toUpperCase(),
          flightNumber: flightNumber.trim(),
          tripType,
          departureDate: departureDate.trim(),
          departureTime: departureTime.trim(),
          arrivalTime: arrivalTime.trim(),
          returnDate: tripType === 'round_trip' ? returnDate.trim() : null,
          returnDepartureTime: tripType === 'round_trip' ? returnDepartureTime.trim() : null,
          returnArrivalTime: tripType === 'round_trip' ? returnArrivalTime.trim() : null,
          returnAirline: tripType === 'round_trip' ? returnAirline.trim().toUpperCase() : null,
          returnFlightNumber: tripType === 'round_trip' ? returnFlightNumber.trim() : null,
          pnr: pnr.trim().toUpperCase(),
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

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to apply edited email event');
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
    returnAirline,
    setReturnAirline,
    returnFlightNumber,
    setReturnFlightNumber,
    pnr,
    setPnr,
    isPoints,
    price,
    setPrice,
    nonFareExtrasAmount,
    setNonFareExtrasAmount,
    currency,
    setCurrency,
    taxesAmount,
    setTaxesAmount,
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