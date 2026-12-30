import { useCallback, useState } from 'react';
import { Flight, TrackedFlightLeg } from '@/types';
import { isValidAirlineCode, resolveCarrierInput } from '@/utils/airline';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { applyReturnFlightAirports, getReturnAirportIssue, keepValidReturnAirports } from '@/utils/returnAirports';
import { appendConnectingLeg, createInitialConnectingLegs, normalizeLegsChain, patchConnectingLeg, removeConnectingLegAt } from '@/hooks/useConnectingLegs';
import { EMPTY_RETURN_DETAILS, isRoundTripFlight, ReturnFlightDetails, validateConnectingLegs } from './convertFlightDetails';

interface ConvertedRoute {
  origin: string;
  destination: string;
  /** True when the return flight was typed instead of picked from a check */
  isManualEntry: boolean;
  monitorsAlternatives: boolean;
}

/** Return flight inputs of the convert window; `onEdit` runs whenever the user changes one by hand. */
export function useConvertReturnState(flight: Flight | null, onEdit: () => void) {
  const [details, setDetails] = useState<ReturnFlightDetails>(EMPTY_RETURN_DETAILS);
  const [draftAirline, setDraftAirline] = useState('');
  const isRoundTrip = isRoundTripFlight(flight);
  const isLayover = details.itineraryType === 'layover' && details.legs.length >= 2;

  const load = useCallback((next: ReturnFlightDetails) => {
    setDetails({ ...next, legs: normalizeLegsChain(next.legs) });
    setDraftAirline('');
  }, []);

  const edit = (update: (prev: ReturnFlightDetails) => ReturnFlightDetails) => {
    onEdit();
    setDetails(update);
  };

  const toNonstop = (prev: ReturnFlightDetails): ReturnFlightDetails => ({
    itineraryType: 'nonstop',
    airline: prev.legs[0]?.airline || prev.airline,
    flightNumber: prev.legs[0]?.flightNumber || prev.flightNumber,
    legs: [],
    returnOrigin: prev.legs[0]?.origin || prev.returnOrigin,
    returnDestination: prev.legs[prev.legs.length - 1]?.destination || prev.returnDestination,
  });

  const setItineraryType = (type: 'nonstop' | 'layover') => {
    if (type === details.itineraryType) return;
    edit((prev) =>
      type === 'nonstop'
        ? toNonstop(prev)
        : {
            ...prev,
            itineraryType: 'layover',
            legs: createInitialConnectingLegs({
              airline: resolveCarrierInput(prev.airline, draftAirline),
              flightNumber: prev.flightNumber,
              origin: prev.returnOrigin || flight?.destination,
              destination: prev.returnDestination || flight?.origin,
            }),
          }
    );
    setDraftAirline('');
  };

  const removeLeg = (index: number) =>
    edit((prev) => (prev.legs.length <= 2 ? toNonstop(prev) : { ...prev, legs: removeConnectingLegAt(prev.legs, index) }));

  const validate = (route: ConvertedRoute): string | null => {
    if (!isRoundTrip) return null;
    if (isLayover) return validateConnectingLegs(details.legs, 'Return leg');
    if (!isValidAirlineCode(resolveCarrierInput(details.airline, draftAirline))) {
      return 'Please enter the return carrier as a valid 2-character IATA airline code (e.g. DL, B6).';
    }
    if (!/^\d+$/.test(details.flightNumber.trim())) return 'Return flight number is required for round trips.';
    if (!route.isManualEntry) return null;
    const issue = getReturnAirportIssue(
      { tripType: 'round_trip', ...route, returnOrigin: details.returnOrigin, returnDestination: details.returnDestination },
      { singleAirportOnly: !route.monitorsAlternatives }
    );
    return issue && `${issue.message}.`;
  };

  /** Typed airports are sent as they are. A picked flight keeps a wider search, such as LON, that covers it. */
  const resolveReturnAirports = ({ origin, destination, isManualEntry, monitorsAlternatives }: ConvertedRoute) => {
    const chosen = { returnOrigin: details.returnOrigin || null, returnDestination: details.returnDestination || null };
    if (isManualEntry || !monitorsAlternatives) return chosen;
    const watched = {
      tripType: 'round_trip' as const,
      origin,
      destination,
      returnOrigin: flight?.returnOrigin,
      returnDestination: flight?.returnDestination,
    };
    const flown = { origin: details.returnOrigin, destination: details.returnDestination };
    return keepValidReturnAirports({ ...watched, ...applyReturnFlightAirports(watched, flown) });
  };

  const buildPayload = (route: ConvertedRoute) =>
    !isRoundTrip
      ? {}
      : {
          returnAirline: isLayover ? details.legs[0].airline : resolveCarrierInput(details.airline, draftAirline),
          returnFlightNumber: isLayover ? details.legs[0].flightNumber.trim() : details.flightNumber.trim(),
          returnLegs: isLayover ? serializeFlightLegs(details.legs) : null,
          // Connecting return legs name their own airports
          ...(isLayover ? {} : resolveReturnAirports(route)),
        };

  return {
    isRoundTrip,
    details,
    draftAirline,
    load,
    validate,
    buildPayload,
    setItineraryType,
    setDraftAirline,
    setAirline: (airline: string) => edit((prev) => ({ ...prev, airline })),
    setFlightNumber: (value: string) => edit((prev) => ({ ...prev, flightNumber: value.replace(/\D/g, '') })),
    setReturnAirports: (updates: { returnOrigin?: string; returnDestination?: string }) =>
      edit((prev) => ({ ...prev, ...updates })),
    updateLeg: (index: number, patch: Partial<TrackedFlightLeg>) =>
      edit((prev) => ({ ...prev, legs: patchConnectingLeg(prev.legs, index, patch) })),
    addLeg: () => edit((prev) => ({ ...prev, legs: appendConnectingLeg(prev.legs) })),
    removeLeg,
  };
}

export type ConvertReturnState = ReturnType<typeof useConvertReturnState>;
