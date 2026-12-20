import { historyDb } from '@/db/history';
import { parseItineraryMetadata } from '@/utils/flightHelpers';
import { normalizeDegradedFilters } from '@/utils/degradedFilters';
import { isBasicUnfilteredOnSearchApi } from '@/utils/standardFareEstimation';
import { DegradedFilterType, Flight } from '@/types';

const isSamePrice = (a: unknown, b: number): boolean =>
  typeof a === 'number' && Math.abs(a - b) < 0.005;

/**
 * Returns the filters that were not applied when the starting price was recorded.
 * The source is the earliest successful check at that price, or else the earliest one that
 * stored a flight at that price (conversions can start from a fare that was not the cheapest).
 * Returns an empty list when no check matches, such as for a starting price entered by hand.
 * Before v1.1.11, SearchApi checks on international routes with checked bags did not record that Basic
 * Economy was unfiltered, so it is added here to keep those prices comparable with newer checks.
 */
export function resolveBaselineDegradedFilters(
  flight: Pick<
    Flight,
    | 'id'
    | 'baselinePrice'
    | 'origin'
    | 'destination'
    | 'cabinClass'
    | 'fareTier'
    | 'checkedBags'
    | 'estimateStandardWithBag'
  >
): DegradedFilterType[] {
  const { baselinePrice } = flight;
  if (!baselinePrice || baselinePrice <= 0) return [];

  const oldestFirst = historyDb
    .getByFlightId(flight.id)
    .filter((record) => record.status === 'Success')
    .reverse();
  const source =
    oldestFirst.find((record) => isSamePrice(record.price, baselinePrice)) ??
    oldestFirst.find((record) =>
      parseItineraryMetadata(record.metadata).some((it) => isSamePrice(it.price, baselinePrice))
    );

  const recorded = normalizeDegradedFilters(source?.degradedFilters);
  const wasBasicUnfiltered =
    source?.sourceUsed === 'searchapi' &&
    !source.standardFareEstimated &&
    isBasicUnfilteredOnSearchApi(flight);
  return wasBasicUnfiltered
    ? normalizeDegradedFilters([...recorded, 'exclude_basic_economy'])
    : recorded;
}
