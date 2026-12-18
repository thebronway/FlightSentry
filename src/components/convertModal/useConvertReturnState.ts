import { useCallback, useState } from 'react';
import { Flight, TrackedFlightLeg } from '@/types';
import { isValidAirlineCode, resolveCarrierInput } from '@/utils/airline';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { appendConnectingLeg, createInitialConnectingLegs, normalizeLegsChain, patchConnectingLeg, removeConnectingLegAt } from '@/hooks/useConnectingLegs';
import { EMPTY_RETURN_DETAILS, isRoundTripFlight, ReturnFlightDetails, validateConnectingLegs } from './convertFlightDetails';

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
              origin: flight?.destination,
              destination: flight?.origin,
            }),
          }
    );
    setDraftAirline('');
  };

  const removeLeg = (index: number) =>
    edit((prev) => (prev.legs.length <= 2 ? toNonstop(prev) : { ...prev, legs: removeConnectingLegAt(prev.legs, index) }));

  const validate = (): string | null => {
    if (!isRoundTrip) return null;
    if (isLayover) return validateConnectingLegs(details.legs, 'Return leg');
    if (!isValidAirlineCode(resolveCarrierInput(details.airline, draftAirline))) {
      return 'Please enter the return carrier as a valid 2-character IATA airline code (e.g. DL, B6).';
    }
    return /^\d+$/.test(details.flightNumber.trim()) ? null : 'Return flight number is required for round trips.';
  };

  const buildPayload = () =>
    !isRoundTrip
      ? {}
      : {
          returnAirline: isLayover ? details.legs[0].airline : resolveCarrierInput(details.airline, draftAirline),
          returnFlightNumber: isLayover ? details.legs[0].flightNumber.trim() : details.flightNumber.trim(),
          returnLegs: isLayover ? serializeFlightLegs(details.legs) : null,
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
    updateLeg: (index: number, patch: Partial<TrackedFlightLeg>) =>
      edit((prev) => ({ ...prev, legs: patchConnectingLeg(prev.legs, index, patch) })),
    addLeg: () => edit((prev) => ({ ...prev, legs: appendConnectingLeg(prev.legs) })),
    removeLeg,
  };
}

export type ConvertReturnState = ReturnType<typeof useConvertReturnState>;
