'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { SearchMode, Flight, Settings, TrackedFlightLeg } from '@/types';
import { useRouteLookup } from '@/hooks/useRouteLookup';
import { hasUnsavedSnapshotChanges, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { getDataSourceStatus } from '@/utils/dataSourceStatus';
import { isPointsCurrency } from '@/utils/format';
import { parsePointsCurrencies } from '@/utils/flightHelpers';
import { deriveOperatingPnrFromLegs } from '@/utils/flightLegs';
import { sanitizeSingleAirportCode, normalizeLegsChain, createInitialConnectingLegs, appendConnectingLeg, patchConnectingLeg, removeConnectingLegAt } from '@/hooks/useConnectingLegs';
import { buildFlightContextLabel, notifySearchFinished, notifySearchStarted } from '@/utils/searchEvents';
import { formatDegradedFiltersSummary, parseDegradedFilters } from '@/utils/degradedFilters';
import { expandFlexDateWindow, formatFlexDateSpan } from '@/utils/flexDates';
import { getReturnLegAirports, normalizeReturnAirports } from '@/utils/returnAirports';
import { readJsonResponse } from '@/utils/httpResponse';
import { getTodayDateString } from '@/utils/date';
import { buildInitialFormState, DEFAULT_FORM_STATE, FlightFormState, ItineraryType, PaymentType, resolveCarrierInput, TrackingOption } from './formDefaults';
import { buildFlightPayload, hasPriceRelevantFlightChanges, validateFlightForm } from './flightFormValidation';

export type { TrackingOption, PaymentType, ItineraryType, FlightFormState };

interface UseFlightModalStateProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (savedFlight?: Flight, isNew?: boolean) => boolean | void;
  onWarning?: (message: string) => void;
  initialFlight?: Flight | null;
  settings?: Settings | null;
}

/** Keeps only airports a single-flight search can use. */
function toSingleReturnAirports(form: FlightFormState): Pick<FlightFormState, 'returnOrigin' | 'returnDestination'> {
  return {
    returnOrigin: sanitizeSingleAirportCode(form.returnOrigin),
    returnDestination: sanitizeSingleAirportCode(form.returnDestination),
  };
}

/** Carries a connecting return's airports over when it becomes a nonstop. */
function toNonstopReturnAirports(form: FlightFormState): Pick<FlightFormState, 'returnOrigin' | 'returnDestination'> {
  const { origin, destination } = getReturnLegAirports(form.returnLegs);
  const { returnOrigin, returnDestination } = normalizeReturnAirports({
    tripType: 'round_trip',
    origin: form.origin,
    destination: form.destination,
    returnOrigin: origin || form.returnOrigin,
    returnDestination: destination || form.returnDestination,
  });
  return { returnOrigin: returnOrigin ?? '', returnDestination: returnDestination ?? '' };
}

export function useFlightModalState({
  isOpen,
  onClose,
  onSuccess,
  onWarning,
  initialFlight,
  settings,
}: UseFlightModalStateProps) {
  const [formData, setFormData] = useState<FlightFormState>(DEFAULT_FORM_STATE);
  const [defaultSettings, setDefaultSettings] = useState<Settings | null>(settings || null);
  const [loading, setLoading] = useState(false);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftAirline, setDraftAirline] = useState('');
  const [draftBookingAirline, setDraftBookingAirline] = useState('');
  const [draftReturnAirline, setDraftReturnAirline] = useState('');

  const prevIsOpenRef = useRef(false);
  const prevInitialFlightIdRef = useRef<number | undefined>(undefined);
  const initialSnapshotRef = useRef<string>('');
  const initialFormStateRef = useRef<FlightFormState>(DEFAULT_FORM_STATE);

  const dsStatus = useMemo(() => getDataSourceStatus(defaultSettings), [defaultSettings]);

  const pointsList: string[] = useMemo(
    () => parsePointsCurrencies(defaultSettings?.pointsCurrencies),
    [defaultSettings?.pointsCurrencies]
  );

  const isPointsFlight = useMemo(() => {
    return (
      formData.paymentType === 'points' ||
      isPointsCurrency(formData.currency) ||
      Boolean(formData.currency && pointsList.includes(formData.currency))
    );
  }, [formData.paymentType, formData.currency, pointsList]);

  const effectiveAirlineInput = useMemo(
    () => resolveCarrierInput(formData.airline, draftAirline),
    [formData.airline, draftAirline]
  );

  const isFlightMode = formData.trackingType === 'flight_watch' || formData.trackingType === 'flight_booked';
  const isMultiLeg = isFlightMode && formData.legs.length >= 2;
  const effectiveSearchMode: SearchMode = isFlightMode ? 'FlightNumber' : 'Route';

  const {
    detectedRoute,
    detectedRoutes,
    routeLookupLoading,
    routeAlert,
    selectRouteCandidate,
    adoptDetectedRoute,
    triggerBlurLookup,
    triggerManualLookup,
    resetLookupState,
  } = useRouteLookup({
    isOpen,
    enabled: isFlightMode && !isMultiLeg,
    skipInitialAutoLookup: Boolean(initialFlight),
    initialLookupSeedId: initialFlight?.id ?? null,
    searchMode: effectiveSearchMode,
    airline: effectiveAirlineInput,
    flightNumber: formData.flightNumber,
    departureDate: formData.departureDate,
    origin: formData.origin,
    destination: formData.destination,
    onAutoPopulate: (origin, destination) => {
      setFormData((prev) => ({ ...prev, origin, destination }));
    },
  });

  useEffect(() => {
    if (settings) {
      setDefaultSettings(settings);
    } else if (isOpen) {
      fetch('/api/settings')
        .then((res) => res.json())
        .then((data) => setDefaultSettings(data))
        .catch((err) => console.error('Failed to load global settings in modal:', err));
    }
  }, [settings, isOpen]);

  useEffect(() => {
    const isOpening = isOpen && !prevIsOpenRef.current;
    const isFlightChanged = isOpen && initialFlight?.id !== prevInitialFlightIdRef.current;

    if (isOpening || isFlightChanged) {
      const nextState = buildInitialFormState(initialFlight, defaultSettings, pointsList);
      setFormData(nextState);
      initialFormStateRef.current = nextState;
      initialSnapshotRef.current = JSON.stringify(nextState);
      setDraftAirline('');
      setDraftBookingAirline('');
      setDraftReturnAirline('');
      setError(null);
      setLookupFailed(false);
    }

    prevIsOpenRef.current = isOpen;
    prevInitialFlightIdRef.current = initialFlight?.id;
  }, [isOpen, initialFlight, defaultSettings, pointsList]);

  const isDirty = useMemo(
    () =>
      hasUnsavedSnapshotChanges(isOpen, initialSnapshotRef.current, JSON.stringify(formData), [
        draftAirline,
        draftBookingAirline,
        draftReturnAirline,
      ]),
    [formData, draftAirline, draftBookingAirline, draftReturnAirline, isOpen]
  );

  const hasPriceRelevantChanges = useMemo(() => {
    if (!isOpen || !initialFlight) return false;
    return hasPriceRelevantFlightChanges(initialFormStateRef.current, formData);
  }, [isOpen, initialFlight, formData]);

  const handleConfirmedClose = useCallback(() => {
    setFormData(DEFAULT_FORM_STATE);
    setDraftAirline('');
    setDraftBookingAirline('');
    setDraftReturnAirline('');
    resetLookupState();
    setError(null);
    setLookupFailed(false);
    onClose();
  }, [onClose, resetLookupState]);

  const {
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
  } = useUnsavedChangesGuard({
    isOpen,
    isDirty,
    onClose: handleConfirmedClose,
  });

  const handleFieldChange = useCallback(
    (updates: Partial<FlightFormState>) => {
      setFormData((prev) => ({ ...prev, ...updates }));
      if (lookupFailed) setLookupFailed(false);
      if (error) setError(null);
    },
    [lookupFailed, error]
  );

  const syncTopLevelFromLegs = (legs: TrackedFlightLeg[], prev: FlightFormState): Partial<FlightFormState> => {
    if (legs.length < 2) return { legs: [] };
    const normalized = normalizeLegsChain(legs);
    const first = normalized[0];
    const last = normalized[normalized.length - 1];
    return {
      legs: normalized,
      airline: first.airline || prev.airline,
      flightNumber: first.flightNumber || prev.flightNumber,
      origin: first.origin,
      destination: last.destination,
      showRouteDetails: true,
    };
  };

  const handleEnableLayover = useCallback(() => {
    setFormData((prev) => {
      if (prev.legs.length >= 2) return prev;
      const carryAirline = resolveCarrierInput(prev.airline, draftAirline);
      const carryBooking = resolveCarrierInput(prev.bookingAirline, draftBookingAirline);
      const initialLegs = createInitialConnectingLegs({
        airline: carryAirline,
        bookingAirline: carryBooking || null,
        flightNumber: prev.flightNumber,
        origin: sanitizeSingleAirportCode(prev.origin) || detectedRoute?.origin || '',
        destination: sanitizeSingleAirportCode(prev.destination) || detectedRoute?.destination || '',
      });
      const cleanOp = (prev.operatingPnr || '').trim().toUpperCase();
      if (cleanOp && cleanOp !== (prev.pnr || '').trim().toUpperCase()) {
        initialLegs[0] = { ...initialLegs[0], pnr: cleanOp };
      }
      return {
        ...prev,
        bookingAirline: carryBooking || prev.bookingAirline,
        ...syncTopLevelFromLegs(initialLegs, prev),
      };
    });
    setDraftAirline('');
    if (error) setError(null);
  }, [detectedRoute, draftAirline, draftBookingAirline, error]);

  const handleAddLayoverLeg = useCallback(() => {
    setFormData((prev) => {
      const nextLegs = appendConnectingLeg(prev.legs);
      if (nextLegs === prev.legs) return prev;
      return { ...prev, ...syncTopLevelFromLegs(nextLegs, prev) };
    });
    if (error) setError(null);
  }, [error]);

  const handleUpdateLayoverLeg = useCallback(
    (index: number, patch: Partial<TrackedFlightLeg>) => {
      setFormData((prev) => {
        if (index < 0 || index >= prev.legs.length) return prev;
        const nextLegs = patchConnectingLeg(prev.legs, index, patch);
        return { ...prev, ...syncTopLevelFromLegs(nextLegs, prev) };
      });
      if (lookupFailed) setLookupFailed(false);
      if (error) setError(null);
    },
    [lookupFailed, error]
  );

  const handleRemoveLayoverLeg = useCallback(
    (index: number) => {
      setFormData((prev) => {
        if (prev.legs.length <= 2) {
          const first = prev.legs[0];
          const last = prev.legs[prev.legs.length - 1];
          return {
            ...prev,
            legs: [],
            airline: first?.airline || prev.airline,
            flightNumber: first?.flightNumber || prev.flightNumber,
            origin: first?.origin || prev.origin,
            destination: last?.destination || prev.destination,
          };
        }
        const filtered = removeConnectingLegAt(prev.legs, index);
        return { ...prev, ...syncTopLevelFromLegs(filtered, prev) };
      });
      if (error) setError(null);
    },
    [error]
  );

  const handleClearLayovers = useCallback(() => {
    setFormData((prev) => {
      if (prev.legs.length === 0) return prev;
      const first = prev.legs[0];
      const last = prev.legs[prev.legs.length - 1];
      const derivedOp = deriveOperatingPnrFromLegs(prev.legs, prev.returnLegs, prev.pnr);
      return {
        ...prev,
        legs: [],
        airline: first?.airline || prev.airline,
        flightNumber: first?.flightNumber || prev.flightNumber,
        origin: first?.origin || prev.origin,
        destination: last?.destination || prev.destination,
        operatingPnr: derivedOp || prev.operatingPnr,
      };
    });
    if (error) setError(null);
  }, [error]);

  const handleItineraryTypeChange = useCallback(
    (nextType: ItineraryType) => {
      if (nextType === 'layover') {
        handleEnableLayover();
      } else {
        handleClearLayovers();
      }
    },
    [handleEnableLayover, handleClearLayovers]
  );

  const handleTripTypeChange = useCallback(
    (nextTripType: 'one_way' | 'round_trip') => {
      setFormData((prev) => ({
        ...prev,
        tripType: nextTripType,
        ...(nextTripType === 'round_trip'
          ? { departureFlexDays: 0 as const, departureFlexDirection: 'both' as const }
          : {}),
        ...(nextTripType === 'one_way'
          ? {
              returnDate: '',
              returnDepartureTime: '',
              returnArrivalTime: '',
              returnArrivalDayOffset: 0,
              returnAirline: '',
              returnFlightNumber: '',
              returnLegs: [],
              returnOrigin: '',
              returnDestination: '',
            }
          : {
              returnAirline: prev.returnAirline || prev.airline,
            }),
      }));
      if (error) setError(null);
    },
    [error]
  );

  const handleReturnItineraryTypeChange = useCallback(
    (nextType: ItineraryType) => {
      setFormData((prev) => {
        if (nextType === 'layover') {
          if (prev.returnLegs.length >= 2) return prev;
          const carryCarrier = resolveCarrierInput(prev.returnAirline, draftReturnAirline) || prev.airline;
          const initialRetLegs = createInitialConnectingLegs({
            airline: carryCarrier,
            flightNumber: prev.returnFlightNumber,
            origin: sanitizeSingleAirportCode(prev.returnOrigin || prev.destination) || detectedRoute?.destination || '',
            destination: sanitizeSingleAirportCode(prev.returnDestination || prev.origin) || detectedRoute?.origin || '',
          });
          return { ...prev, returnLegs: initialRetLegs };
        }
        if (prev.returnLegs.length === 0) return prev;
        return {
          ...prev,
          ...toNonstopReturnAirports(prev),
          returnLegs: [],
          returnAirline: prev.returnLegs[0]?.airline || prev.returnAirline,
          returnFlightNumber: prev.returnLegs[0]?.flightNumber || prev.returnFlightNumber,
        };
      });
      setDraftReturnAirline('');
      if (error) setError(null);
    },
    [detectedRoute, draftReturnAirline, error]
  );

  const handleAddReturnLayoverLeg = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      returnLegs: appendConnectingLeg(prev.returnLegs),
    }));
  }, []);

  const handleUpdateReturnLayoverLeg = useCallback(
    (index: number, patch: Partial<TrackedFlightLeg>) => {
      setFormData((prev) => {
        const nextLegs = patchConnectingLeg(prev.returnLegs, index, patch);
        return {
          ...prev,
          returnLegs: nextLegs,
          returnAirline: nextLegs[0]?.airline || prev.returnAirline,
          returnFlightNumber: nextLegs[0]?.flightNumber || prev.returnFlightNumber,
        };
      });
    },
    []
  );

  const handleRemoveReturnLayoverLeg = useCallback((index: number) => {
    setFormData((prev) => {
      if (prev.returnLegs.length <= 2) {
        return {
          ...prev,
          ...toNonstopReturnAirports(prev),
          returnLegs: [],
          returnAirline: prev.returnLegs[0]?.airline || prev.returnAirline,
          returnFlightNumber: prev.returnLegs[0]?.flightNumber || prev.returnFlightNumber,
        };
      }
      return {
        ...prev,
        returnLegs: removeConnectingLegAt(prev.returnLegs, index),
      };
    });
  }, []);

  const handleTrackingTypeChange = useCallback((newType: TrackingOption) => {
    setFormData((prev) => {
      if (newType === 'route_watch' && (prev.isManual || prev.paymentType === 'points')) {
        return prev;
      }
      const restrictSingle = newType !== 'route_watch' && !prev.monitorRouteAlternatives;
      return {
        ...prev,
        trackingType: newType,
        departureFlexDays: newType === 'route_watch' ? prev.departureFlexDays : 0,
        departureFlexDirection: newType === 'route_watch' ? prev.departureFlexDirection : 'both',
        legs: newType === 'route_watch' ? [] : prev.legs,
        showRouteDetails: newType === 'route_watch' ? true : prev.showRouteDetails,
        origin: restrictSingle ? sanitizeSingleAirportCode(prev.origin) : prev.origin,
        destination: restrictSingle ? sanitizeSingleAirportCode(prev.destination) : prev.destination,
        ...(restrictSingle ? toSingleReturnAirports(prev) : {}),
      };
    });
  }, []);

  const handlePaymentTypeChange = useCallback(
    (newPaymentType: PaymentType) => {
      setFormData((prev) => {
        const isPoints = newPaymentType === 'points';
        const nextCurrency = isPoints ? 'PTS' : defaultSettings?.currency || 'USD';
        const preserveManual =
          !isPoints && Boolean(initialFlight?.isManual === 1 && !isPointsCurrency(initialFlight?.currency));
        const nextManual = isPoints ? true : preserveManual;
        const nextTrackingType: TrackingOption =
          (isPoints || nextManual) && prev.trackingType === 'route_watch'
            ? 'flight_watch'
            : prev.trackingType;
        const restrictSingle = nextTrackingType !== 'route_watch' && !prev.monitorRouteAlternatives;
        return {
          ...prev,
          trackingType: nextTrackingType,
          departureFlexDays: nextTrackingType === 'route_watch' ? prev.departureFlexDays : 0,
          departureFlexDirection:
            nextTrackingType === 'route_watch' ? prev.departureFlexDirection : 'both',
          paymentType: newPaymentType,
          currency: nextCurrency,
          nonFareExtrasAmount: isPoints ? '' : prev.nonFareExtrasAmount,
          purchaseInputScale: isPoints ? 'per_person' : prev.passengers > 1 ? 'group_total' : 'per_person',
          taxesAmount: isPoints ? prev.taxesAmount : '',
          isManual: nextManual,
          pauseTracking: isPoints ? true : preserveManual,
          monitorRouteAlternatives: isPoints ? false : prev.monitorRouteAlternatives,
          showRouteDetails: isPoints ? true : prev.showRouteDetails,
          origin: restrictSingle ? sanitizeSingleAirportCode(prev.origin) : prev.origin,
          destination: restrictSingle ? sanitizeSingleAirportCode(prev.destination) : prev.destination,
          ...(restrictSingle ? toSingleReturnAirports(prev) : {}),
        };
      });
    },
    [defaultSettings, initialFlight]
  );

  const handleCurrencyChange = useCallback(
    (newCurrency: string) => {
      const isPoints = isPointsCurrency(newCurrency) || pointsList.includes(newCurrency);
      setFormData((prev) => {
        const wasPoints = prev.paymentType === 'points';
        const preserveManual =
          !isPoints && Boolean(initialFlight?.isManual === 1 && !isPointsCurrency(initialFlight?.currency));
        const nextManual = isPoints ? true : wasPoints ? preserveManual : prev.isManual;
        const nextPause = isPoints ? true : wasPoints ? preserveManual : prev.pauseTracking;
        const nextTrackingType: TrackingOption =
          (isPoints || nextManual) && prev.trackingType === 'route_watch'
            ? 'flight_watch'
            : prev.trackingType;
        const restrictSingle = nextTrackingType !== 'route_watch' && !prev.monitorRouteAlternatives;
        return {
          ...prev,
          trackingType: nextTrackingType,
          departureFlexDays: nextTrackingType === 'route_watch' ? prev.departureFlexDays : 0,
          departureFlexDirection:
            nextTrackingType === 'route_watch' ? prev.departureFlexDirection : 'both',
          currency: newCurrency,
          nonFareExtrasAmount: isPoints ? '' : prev.nonFareExtrasAmount,
          purchaseInputScale: isPoints ? 'per_person' : prev.passengers > 1 ? 'group_total' : 'per_person',
          taxesAmount: isPoints ? prev.taxesAmount : '',
          paymentType: isPoints ? 'points' : 'cash',
          isManual: nextManual,
          pauseTracking: nextPause,
          monitorRouteAlternatives: isPoints || nextManual || nextPause ? false : prev.monitorRouteAlternatives,
          showRouteDetails: isPoints ? true : prev.showRouteDetails,
          origin: restrictSingle ? sanitizeSingleAirportCode(prev.origin) : prev.origin,
          destination: restrictSingle ? sanitizeSingleAirportCode(prev.destination) : prev.destination,
          ...(restrictSingle ? toSingleReturnAirports(prev) : {}),
        };
      });
    },
    [pointsList, initialFlight]
  );

  const handleToggleRouteAlternatives = useCallback(
    (enabled: boolean) => {
      setFormData((prev) => {
        const updates: Partial<FlightFormState> = { monitorRouteAlternatives: enabled };
        if (!enabled && prev.trackingType !== 'route_watch') {
          updates.origin = sanitizeSingleAirportCode(prev.origin) || detectedRoute?.origin || '';
          updates.destination = sanitizeSingleAirportCode(prev.destination) || detectedRoute?.destination || '';
          Object.assign(updates, toSingleReturnAirports(prev));
        }
        if (enabled && defaultSettings) {
          if (!prev.includedAirlines && defaultSettings.defaultIncludedAirlines) {
            updates.includedAirlines = defaultSettings.defaultIncludedAirlines;
          }
          if (!prev.excludedAirlines && defaultSettings.defaultExcludedAirlines) {
            updates.excludedAirlines = defaultSettings.defaultExcludedAirlines;
          }
          if (
            prev.maxStops === null &&
            defaultSettings.defaultMaxStops !== null &&
            defaultSettings.defaultMaxStops !== undefined
          ) {
            updates.maxStops = defaultSettings.defaultMaxStops;
          }
          if (!prev.noRedeye && defaultSettings.defaultNoRedeye === 1) {
            updates.noRedeye = true;
          }
        }
        return { ...prev, ...updates };
      });
    },
    [defaultSettings, detectedRoute]
  );

  const executeSave = async (refreshAfterEdit: boolean) => {
    setError(null);
    setLookupFailed(false);

    const validationError = validateFlightForm({
      formData,
      draftAirline,
      draftBookingAirline,
      draftReturnAirline,
      initialFlight,
      defaultSettings,
      isPointsFlight,
      dsStatus,
      detectedRoute,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    const { isAutomatedDisabled, effectiveOrigin, effectiveDest, cleanAirline, cleanFlightNum, payload } =
      buildFlightPayload({
        formData,
        draftAirline,
        draftBookingAirline,
        draftReturnAirline,
        defaultSettings,
        isPointsFlight,
        detectedRoute,
      });

    const shouldRunFareSearch =
      !isAutomatedDisabled &&
      ((!initialFlight) || (Boolean(initialFlight) && refreshAfterEdit && initialFlight?.status !== 'Past'));

    const modalContext = buildFlightContextLabel({
      origin: effectiveOrigin,
      destination: effectiveDest,
      tripType: payload.tripType,
      returnOrigin: payload.returnOrigin,
      returnDestination: payload.returnDestination,
      airline: cleanAirline,
      flightNumber: cleanFlightNum,
    });
    const flexDatesForSearch =
      payload.departureFlexDays > 0
        ? expandFlexDateWindow(payload.departureDate, payload.departureFlexDays, {
            minDate: getTodayDateString(defaultSettings?.timezone),
            direction: payload.departureFlexDirection,
          })
        : [];
    const flexSubStatus =
      flexDatesForSearch.length > 1
        ? `Checking ${flexDatesForSearch.length} dates (${formatFlexDateSpan(
            payload.departureDate,
            payload.departureFlexDays,
            {
              minDate: getTodayDateString(defaultSettings?.timezone),
              direction: payload.departureFlexDirection,
            }
          )}) — anti-bot pacing adds ~3–6s between dates`
        : null;

    const searchToken = shouldRunFareSearch
      ? notifySearchStarted({
          flightId: initialFlight?.id ?? null,
          searchKind: 'fare_search',
          context: modalContext.context,
          route: modalContext.route,
          flightNumber: modalContext.flightNumber,
          subStatus: flexSubStatus,
        })
      : '';
    let searchOk = false;
    let searchErr: string | null = null;

    try {
      const endpoint = initialFlight ? `/api/flights/${initialFlight.id}` : '/api/flights';
      const method = initialFlight ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(!initialFlight && searchToken ? { 'X-Search-Token': searchToken } : {}),
        },
        body: JSON.stringify(payload),
      });

      const saveParsed = await readJsonResponse<Flight>(res, 'Failed to save flight');
      if (!saveParsed.ok) {
        const errMessage = saveParsed.errorMessage || 'Failed to save flight';
        searchErr = errMessage;
        setLookupFailed(true);
        throw new Error(errMessage);
      }

      const savedFlight = saveParsed.data;

      if (initialFlight && refreshAfterEdit && !isAutomatedDisabled && initialFlight.status !== 'Past') {
        const checkRes = await fetch(`/api/flights/${initialFlight.id}/check`, {
          method: 'POST',
          headers: {
            ...(searchToken ? { 'X-Search-Token': searchToken } : {}),
          },
        });
        const checkParsed = await readJsonResponse(
          checkRes,
          'Flight saved, but refreshing live fare results failed.'
        );
        if (!checkParsed.ok) {
          searchErr =
            checkParsed.errorMessage ||
            'Flight saved, but refreshing live fare results failed.';
          setFormData(DEFAULT_FORM_STATE);
          onSuccess(savedFlight ?? undefined, false);
          onClose();
          return;
        }
        const degraded = parseDegradedFilters(checkParsed.data?.degradedFilters);
        if (degraded.length > 0) {
          onWarning?.(
            `Filter warning: ${formatDegradedFiltersSummary(degraded)}. Drop alerts are held back unless the starting price had the same limitation.`
          );
        }
      }

      searchOk = true;
      setFormData(DEFAULT_FORM_STATE);
      setLookupFailed(false);
      const handledNavigation = onSuccess(savedFlight ?? undefined, !initialFlight);
      if (handledNavigation !== true) {
        onClose();
      }
    } catch (err: any) {
      searchErr = err.message;
      setError(err.message);
    } finally {
      if (searchToken) {
        notifySearchFinished(searchToken, { ok: searchOk, errorMessage: searchErr });
      }
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSave(false);
  };

  const handleSaveAndRefresh = useCallback(async () => {
    if (loading) return;
    await executeSave(true);
  }, [loading, formData, draftAirline, draftBookingAirline, draftReturnAirline, initialFlight, defaultSettings, isPointsFlight, dsStatus, detectedRoute, onSuccess, onWarning, onClose]);

  return {
    formData,
    defaultSettings,
    pointsList,
    isPointsFlight,
    dsStatus,
    loading,
    lookupFailed,
    error,
    isDirty,
    showUnsavedPrompt,
    detectedRoute,
    detectedRoutes,
    routeLookupLoading,
    routeAlert,
    selectRouteCandidate,
    adoptDetectedRoute,
    triggerBlurLookup,
    triggerManualLookup,
    handleFieldChange,
    itineraryType: (isMultiLeg ? 'layover' : 'nonstop') as ItineraryType,
    returnItineraryType: (formData.returnLegs.length >= 2 ? 'layover' : 'nonstop') as ItineraryType,
    setDraftAirline,
    setDraftBookingAirline,
    setDraftReturnAirline,
    handleTripTypeChange,
    handleItineraryTypeChange,
    handleReturnItineraryTypeChange,
    handleEnableLayover,
    handleAddLayoverLeg,
    handleUpdateLayoverLeg,
    handleRemoveLayoverLeg,
    handleAddReturnLayoverLeg,
    handleUpdateReturnLayoverLeg,
    handleRemoveReturnLayoverLeg,
    handleClearLayovers,
    handleTrackingTypeChange,
    handlePaymentTypeChange,
    handleCurrencyChange,
    handleToggleRouteAlternatives,
    hasPriceRelevantChanges,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
    handleSubmit,
    handleSaveAndRefresh,
  };
}