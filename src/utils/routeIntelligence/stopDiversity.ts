import { IgnoredItineraryRule, RouteItinerary } from '@/types';
import { extractItineraryDepartureDate } from '@/utils/flexDates';
import { isItineraryIgnored, parseIgnoredItineraries } from '@/utils/ignoredItineraries';
import { selectDiverseItineraries } from './carrierDiversity';
import { isNonstopItinerary, isConnectingItinerary } from './stopFilter';

const MAX_RETAINED_IGNORED_PER_CHECK = 8;

export function ensureStopCategoryRepresentation(
  itineraries: RouteItinerary[],
  maxLimit: number = 12,
  diversityEnabled: boolean = true,
  ignoredRulesInput?: string | IgnoredItineraryRule[] | null
): RouteItinerary[] {
  if (!itineraries || itineraries.length === 0) return [];
  const limit = Math.max(1, maxLimit);
  const ignoredRules = Array.isArray(ignoredRulesInput)
    ? ignoredRulesInput
    : parseIgnoredItineraries(ignoredRulesInput);

  const getKey = (it: RouteItinerary) =>
    `${(it.airline || '').toUpperCase()}|${it.flightNumber || ''}|${it.departureDate || ''}|${it.departureTime || ''}|${it.price}`;

  const seen = new Set<string>();
  const activeUnique: RouteItinerary[] = [];
  const ignoredUnique: RouteItinerary[] = [];

  for (const it of itineraries) {
    if (typeof it.price !== 'number' || it.price <= 0) continue;
    const key = getKey(it);
    if (seen.has(key)) continue;
    seen.add(key);

    if (ignoredRules.length > 0 && isItineraryIgnored(it, ignoredRules)) {
      ignoredUnique.push(it);
    } else {
      activeUnique.push(it);
    }
  }

  activeUnique.sort((a, b) => a.price - b.price);
  ignoredUnique.sort((a, b) => a.price - b.price);

  const retainedIgnored = ignoredUnique.slice(0, MAX_RETAINED_IGNORED_PER_CHECK);

  // When itineraries span multiple departure dates (flexible date window), guarantee
  // representation for every date so 1-2 cheap days cannot crowd out the rest of the window.
  const byDate = new Map<string, RouteItinerary[]>();
  for (const it of activeUnique) {
    const depDate = extractItineraryDepartureDate(it) || '_undated';
    const bucket = byDate.get(depDate);
    if (bucket) bucket.push(it);
    else byDate.set(depDate, [it]);
  }

  if (byDate.size > 1) {
    const perDateLimit = Math.max(4, Math.ceil(limit / byDate.size));
    const dateBalanced: RouteItinerary[] = [];
    for (const pool of Array.from(byDate.values())) {
      const ns = selectDiverseItineraries(
        pool.filter(isNonstopItinerary),
        perDateLimit,
        diversityEnabled
      );
      const conn = selectDiverseItineraries(
        pool.filter(isConnectingItinerary),
        perDateLimit,
        diversityEnabled
      );
      dateBalanced.push(...ns, ...conn);
    }
    return [...dateBalanced, ...retainedIgnored].sort((a, b) => a.price - b.price);
  }

  const nonstopPool = activeUnique.filter(isNonstopItinerary);
  const connectingPool = activeUnique.filter(isConnectingItinerary);

  const nonstopSelected = selectDiverseItineraries(nonstopPool, limit, diversityEnabled);
  const connectingSelected = selectDiverseItineraries(connectingPool, limit, diversityEnabled);

  return [...nonstopSelected, ...connectingSelected, ...retainedIgnored].sort(
    (a, b) => a.price - b.price
  );
}