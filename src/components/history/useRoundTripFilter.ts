import { useEffect, useMemo, useState } from 'react';
import { Flight, PriceHistory } from '@/types';
import { buildRoundTripOptions, EMPTY_ROUND_TRIP_SELECTION, getLatestRoundTripPairs, isRoundTripSelectionActive, matchesRoundTripSelection, resolveRoundTripSelection, RoundTripSelection } from '@/utils/roundTripPairs';

/** View-only outbound/return choice for round-trip route watches; never saved or used for alerts. */
export function useRoundTripFilter(flight: Flight | null, history: PriceHistory[]) {
  const [requested, setRequested] = useState<RoundTripSelection>(EMPTY_ROUND_TRIP_SELECTION);

  useEffect(() => {
    setRequested(EMPTY_ROUND_TRIP_SELECTION);
  }, [flight?.id]);

  const isSupported = flight?.tripType === 'round_trip' && flight.searchMode === 'Route';
  const pairs = useMemo(
    () => (isSupported ? getLatestRoundTripPairs(history, flight?.ignoredItineraries) : []),
    [isSupported, history, flight?.ignoredItineraries]
  );

  return useMemo(() => {
    const selection = resolveRoundTripSelection(pairs, requested);
    const hasChoices =
      buildRoundTripOptions(pairs, 'outbound', EMPTY_ROUND_TRIP_SELECTION).length > 1 ||
      buildRoundTripOptions(pairs, 'inbound', EMPTY_ROUND_TRIP_SELECTION).length > 1;
    return {
      isAvailable: hasChoices,
      selection,
      activeSelection: hasChoices && isRoundTripSelectionActive(selection) ? selection : null,
      outboundOptions: buildRoundTripOptions(pairs, 'outbound', selection),
      inboundOptions: buildRoundTripOptions(pairs, 'inbound', selection),
      matchingCount: pairs.filter((it) => matchesRoundTripSelection(it, selection)).length,
      totalCount: pairs.length,
      setSelection: setRequested,
    };
  }, [pairs, requested]);
}

export type RoundTripFilter = ReturnType<typeof useRoundTripFilter>;
