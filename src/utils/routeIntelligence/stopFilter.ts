import { IgnoredItineraryRule, PriceHistory, RouteItinerary } from '@/types';
import { projectHistoryExcludingIgnored } from '@/utils/ignoredItineraries';
import { findTrackedItinerary, resolveCheckWinner, TrackedItineraryTarget } from '@/utils/trackedItinerary';
import { parseHistoryItineraries } from './itineraryParser';

export type StopViewMode = 'nonstop-only' | 'all-stops';

function resolveSliceStops(stops?: number, isNonstop?: boolean): number {
  if (typeof stops === 'number') return stops;
  return isNonstop === false ? 1 : 0;
}

/** Highest stop count across the outbound and (when present) return slices. */
export function getItineraryStopCount(it: RouteItinerary): number {
  return Math.max(
    resolveSliceStops(it.stops, it.isNonstop),
    resolveSliceStops(it.returnStops, it.returnIsNonstop)
  );
}

/** A round-trip itinerary is nonstop only when both directions are nonstop. */
export function isNonstopItinerary(it: RouteItinerary): boolean {
  return getItineraryStopCount(it) === 0;
}

export function isConnectingItinerary(it: RouteItinerary): boolean {
  return !isNonstopItinerary(it);
}

export function filterItinerariesByStopView(
  itineraries: RouteItinerary[],
  viewMode: StopViewMode
): RouteItinerary[] {
  if (viewMode === 'nonstop-only') {
    return itineraries.filter(isNonstopItinerary);
  }
  return itineraries;
}

export function filterHistoryForStopView(
  history: PriceHistory[],
  viewMode: StopViewMode,
  flightMaxStops?: number | null,
  ignoredRulesInput?: string | IgnoredItineraryRule[] | null,
  flightContext?: { origin?: string | null; destination?: string | null; trackedTarget?: TrackedItineraryTarget | null }
): PriceHistory[] {
  const activeHistory = projectHistoryExcludingIgnored(history, ignoredRulesInput, flightContext);
  const result: PriceHistory[] = [];

  for (const record of activeHistory) {
    if (record.status !== 'Success') {
      result.push(record);
      continue;
    }

    const itineraries = parseHistoryItineraries(record);
    if (itineraries.length === 0) {
      if (viewMode === 'nonstop-only' && flightMaxStops !== 0) {
        continue;
      }
      result.push(record);
      continue;
    }

    // The tracked flight stays visible even when the stops view would hide it
    const target = flightContext?.trackedTarget;
    const tracked = target ? findTrackedItinerary(itineraries, target) : null;
    const inView = new Set(filterItinerariesByStopView(itineraries, viewMode));
    const matching = itineraries.filter(
      it => (it === tracked || inView.has(it)) && typeof it.price === 'number' && it.price > 0
    );
    if (matching.length === 0) {
      continue;
    }

    const sortedMatching = [...matching].sort((a, b) => a.price - b.price);

    result.push({
      ...record,
      ...resolveCheckWinner(record, itineraries, sortedMatching, flightContext?.trackedTarget),
      metadata: JSON.stringify(sortedMatching),
    });
  }

  return result;
}