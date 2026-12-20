import { DepartureFlexDays, DepartureFlexDirection, Flight, IgnoredItineraryRule, PriceHistory, RouteItinerary } from '@/types';
import { extractIsoDatePrefix } from '@/utils/date';
import { parseItineraryMetadata } from '@/utils/flightHelpers';
import { filterOutIgnoredItineraries } from '@/utils/ignoredItineraries';
import { getItineraryStopCount } from '@/utils/routeIntelligence/stopFilter';
import { getVisibleLatestItineraries } from '@/utils/visibleItineraries';

export const FLEX_DATE_SERIES_COLORS = [
  '#38bdf8', // sky-400
  '#34d399', // emerald-400
  '#fbbf24', // amber-400
  '#c084fc', // purple-400
  '#fb7185', // rose-400
  '#2dd4bf', // teal-400
  '#f97316', // orange-500
] as const;

export function getFlexDateColor(index: number): string {
  return FLEX_DATE_SERIES_COLORS[Math.abs(index) % FLEX_DATE_SERIES_COLORS.length];
}

export function normalizeDepartureFlexDays(
  raw?: number | null,
  options?: { tripType?: string | null; searchMode?: string | null }
): DepartureFlexDays {
  if (options?.tripType && options.tripType !== 'one_way') return 0;
  if (options?.searchMode && options.searchMode !== 'Route') return 0;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const clamped = Math.min(3, Math.max(0, Math.trunc(raw)));
  return clamped as DepartureFlexDays;
}

export function normalizeDepartureFlexDirection(
  raw?: string | null
): DepartureFlexDirection {
  if (raw === 'before' || raw === 'after' || raw === 'both') {
    return raw;
  }
  return 'both';
}

export function formatFlexOptionValue(
  days: number,
  direction?: string | null
): string {
  const flex = normalizeDepartureFlexDays(days);
  if (flex === 0) return '0';
  const dir = normalizeDepartureFlexDirection(direction);
  return `${dir}:${flex}`;
}

export function parseFlexOptionValue(raw: string): {
  days: DepartureFlexDays;
  direction: DepartureFlexDirection;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '0') {
    return { days: 0, direction: 'both' };
  }
  const [dirPart, daysPart] = trimmed.split(':');
  const days = normalizeDepartureFlexDays(parseInt(daysPart || dirPart, 10));
  if (days === 0) return { days: 0, direction: 'both' };
  const direction = normalizeDepartureFlexDirection(daysPart ? dirPart : 'both');
  return { days, direction };
}

export function formatFlexBadgeSuffix(
  flexDays?: number | null,
  direction?: string | null
): string {
  const flex = normalizeDepartureFlexDays(flexDays);
  if (flex === 0) return '';
  const dir = normalizeDepartureFlexDirection(direction);
  if (dir === 'before') return `-${flex}d`;
  if (dir === 'after') return `+${flex}d`;
  return `±${flex}d`;
}

export function addDaysToIsoDate(dateStr: string, offsetDays: number): string {
  const match = (dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const dt = new Date(Date.UTC(year, month, day + Math.trunc(offsetDays)));
  return dt.toISOString().split('T')[0];
}

export function getFlexWindowEndDate(
  anchorDate: string,
  flexDays?: number | null,
  direction?: string | null
): string {
  const cleanAnchor = extractIsoDatePrefix(anchorDate) || anchorDate;
  const flex = normalizeDepartureFlexDays(flexDays);
  if (flex === 0) return cleanAnchor;
  const dir = normalizeDepartureFlexDirection(direction);
  return dir === 'before' ? cleanAnchor : addDaysToIsoDate(cleanAnchor, flex);
}

/**
 * Expands an anchor YYYY-MM-DD date according to `flexDays` (1–3) and
 * `direction` ('both' = ±N, 'before' = -N..0, 'after' = 0..+N),
 * optionally clamping out dates earlier than `minDate` (e.g. local today).
 */
export function expandFlexDateWindow(
  anchorDate: string,
  flexDays?: number | null,
  options?: { minDate?: string | null; direction?: DepartureFlexDirection | string | null }
): string[] {
  const cleanAnchor = extractIsoDatePrefix(anchorDate);
  if (!cleanAnchor) return [];
  const flex = normalizeDepartureFlexDays(flexDays);
  if (flex === 0) return [cleanAnchor];

  const dir = normalizeDepartureFlexDirection(options?.direction);
  const startOffset = dir === 'after' ? 0 : -flex;
  const endOffset = dir === 'before' ? 0 : flex;

  const minDate = extractIsoDatePrefix(options?.minDate);
  const dates: string[] = [];
  for (let offset = startOffset; offset <= endOffset; offset++) {
    const candidate = addDaysToIsoDate(cleanAnchor, offset);
    if (!minDate || candidate >= minDate) {
      dates.push(candidate);
    }
  }

  return dates.length > 0 ? dates : [cleanAnchor];
}

export function getFlexDateSpanBounds(
  anchorDate: string,
  flexDays?: number | null,
  options?: { minDate?: string | null; direction?: DepartureFlexDirection | string | null }
): { startDate: string; endDate: string; dates: string[] } {
  const dates = expandFlexDateWindow(anchorDate, flexDays, options);
  return {
    startDate: dates[0] || anchorDate,
    endDate: dates[dates.length - 1] || anchorDate,
    dates,
  };
}

export function formatShortFlexDate(
  dateStr: string,
  options?: { includeWeekday?: boolean }
): string {
  const clean = extractIsoDatePrefix(dateStr);
  if (!clean) return dateStr;
  const parts = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-US', {
    ...(options?.includeWeekday ? { weekday: 'short' } : {}),
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatFlexDateSpan(
  anchorDate: string,
  flexDays?: number | null,
  options?: { minDate?: string | null; direction?: DepartureFlexDirection | string | null }
): string {
  const flex = normalizeDepartureFlexDays(flexDays);
  if (flex === 0) return anchorDate;
  const suffix = formatFlexBadgeSuffix(flex, options?.direction);
  const { startDate, endDate } = getFlexDateSpanBounds(anchorDate, flex, options);
  if (startDate === endDate) return `${formatShortFlexDate(startDate)} (${suffix})`;
  return `${formatShortFlexDate(startDate)} – ${formatShortFlexDate(endDate)} (${suffix})`;
}

export function extractItineraryDepartureDate(
  it: Pick<RouteItinerary, 'departureDate' | 'departureTime' | 'legs'>,
  fallbackDate?: string | null
): string | null {
  const explicit = extractIsoDatePrefix(it.departureDate);
  if (explicit) return explicit;

  const fromDepTime = extractIsoDatePrefix(it.departureTime);
  if (fromDepTime) return fromDepTime;

  if (Array.isArray(it.legs) && it.legs.length > 0) {
    const fromFirstLeg = extractIsoDatePrefix(it.legs[0]?.departureTime);
    if (fromFirstLeg) return fromFirstLeg;
  }

  return extractIsoDatePrefix(fallbackDate);
}

export interface WinningFlexDateSummary {
  date: string;
  price: number;
  airline: string | null;
  flightNumber: string | null;
}

export function resolveWinningFlexDate(
  flight: Pick<
    Flight,
    'departureDate' | 'departureFlexDays' | 'tripType' | 'searchMode' | 'latestMetadata' | 'ignoredItineraries' | 'maxStops' | 'currentPrice'
  >
): WinningFlexDateSummary | null {
  const flex = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });
  if (flex === 0) return null;

  const itineraries = getVisibleLatestItineraries(flight).filter(
    (it) => typeof it.price === 'number' && it.price > 0
  );
  if (itineraries.length === 0) return null;

  const dated = itineraries
    .map((it) => ({
      it,
      date: extractItineraryDepartureDate(it, flight.departureDate),
    }))
    .filter((entry): entry is { it: RouteItinerary; date: string } => Boolean(entry.date));

  if (dated.length === 0) return null;

  dated.sort((a, b) => {
    if (a.it.price !== b.it.price) return a.it.price - b.it.price;
    return a.date.localeCompare(b.date);
  });

  const best = dated[0];
  return {
    date: best.date,
    price: best.it.price,
    airline: best.it.airline ? best.it.airline.toUpperCase() : null,
    flightNumber: best.it.flightNumber || null,
  };
}

/**
 * Resolves the departure date to open in external verification links (Google Flights / KAYAK):
 * returns the winning cheapest date when `departureFlexDays > 0` and flex data exists,
 * otherwise falls back to the flight's anchor `departureDate`.
 */
export function resolveEffectiveVerificationDate(
  flight: Pick<
    Flight,
    'departureDate' | 'departureFlexDays' | 'tripType' | 'searchMode' | 'latestMetadata' | 'ignoredItineraries' | 'maxStops' | 'currentPrice'
  >
): string {
  const winning = resolveWinningFlexDate(flight);
  return winning?.date || flight.departureDate;
}

/**
 * Projects a flight's PriceHistory[] down to itineraries departing on `targetDate`,
 * recalculating each Success check's winning price, airline, and flightNumber.
 * Pass `maxStops` to leave out flights above a watch's stop limit, which nonstop watches store for comparison.
 */
export function projectHistoryForFlexDate(
  history: PriceHistory[],
  targetDate: string,
  ignoredRulesInput?: string | IgnoredItineraryRule[] | null,
  fallbackAnchorDate?: string | null,
  maxStops?: number | null
): PriceHistory[] {
  const cleanTarget = extractIsoDatePrefix(targetDate);
  if (!cleanTarget || history.length === 0) return history;

  const projected: PriceHistory[] = [];
  for (const record of history) {
    if (record.status !== 'Success') {
      continue;
    }

    const rawItineraries = filterOutIgnoredItineraries(
      parseItineraryMetadata(record.metadata).filter(
        (it) => typeof it.price === 'number' && it.price > 0
      ),
      ignoredRulesInput
    );

    const matching = rawItineraries
      .filter((it) => extractItineraryDepartureDate(it, fallbackAnchorDate) === cleanTarget)
      .filter((it) => typeof maxStops !== 'number' || getItineraryStopCount(it) <= maxStops)
      .sort((a, b) => a.price - b.price);

    if (matching.length === 0) continue;

    const winner = matching[0];
    projected.push({
      ...record,
      price: winner.price,
      airline: winner.airline || record.airline,
      flightNumber: winner.flightNumber || null,
      metadata: JSON.stringify(matching),
    });
  }

  return projected;
}

export interface FlexDateMatrixRow {
  date: string;
  isAnchor: boolean;
  isCheapest: boolean;
  hasData: boolean;
  currentLowestPrice: number | null;
  deltaFromCheapest: number | null;
  allTimeLow: number | null;
  allTimeHigh: number | null;
  bestAirline: string | null;
  bestFlightNumber: string | null;
  bestOrigin: string | null;
  bestDestination: string | null;
  bestStops: number | null;
  itineraryCount: number;
  color: string;
}

export function computeFlexDateMatrix(
  history: PriceHistory[],
  dates: string[],
  anchorDate: string,
  ignoredRulesInput?: string | IgnoredItineraryRule[] | null
): FlexDateMatrixRow[] {
  const sortedHistory = [...history]
    .filter((h) => h.status === 'Success')
    .sort((a, b) => new Date(a.checkedAt).getTime() - new Date(b.checkedAt).getTime());

  const cleanAnchor = extractIsoDatePrefix(anchorDate) || anchorDate;

  const draftRows = dates.map((date, idx) => {
    const allPrices: number[] = [];
    let latestBest: RouteItinerary | null = null;
    let latestCount = 0;

    for (const check of sortedHistory) {
      const itins = filterOutIgnoredItineraries(
        parseItineraryMetadata(check.metadata).filter(
          (it) =>
            typeof it.price === 'number' &&
            it.price > 0 &&
            extractItineraryDepartureDate(it, cleanAnchor) === date
        ),
        ignoredRulesInput
      ).sort((a, b) => a.price - b.price);

      if (itins.length > 0) {
        allPrices.push(itins[0].price);
        latestBest = itins[0];
        latestCount = itins.length;
      }
    }

    const currentLowestPrice = latestBest ? latestBest.price : null;
    return {
      date,
      isAnchor: date === cleanAnchor,
      isCheapest: false,
      hasData: currentLowestPrice !== null,
      currentLowestPrice,
      deltaFromCheapest: null as number | null,
      allTimeLow: allPrices.length > 0 ? Math.min(...allPrices) : null,
      allTimeHigh: allPrices.length > 0 ? Math.max(...allPrices) : null,
      bestAirline: latestBest?.airline ? latestBest.airline.toUpperCase() : null,
      bestFlightNumber: latestBest?.flightNumber || null,
      bestOrigin: latestBest?.origin || null,
      bestDestination: latestBest?.destination || null,
      bestStops:
        latestBest !== null
          ? typeof latestBest.stops === 'number'
            ? latestBest.stops
            : latestBest.isNonstop
            ? 0
            : null
          : null,
      itineraryCount: latestCount,
      color: getFlexDateColor(idx),
    };
  });

  const priced = draftRows
    .map((r) => r.currentLowestPrice)
    .filter((p): p is number => typeof p === 'number' && p > 0);
  const globalMin = priced.length > 0 ? Math.min(...priced) : null;

  return draftRows.map((row) => ({
    ...row,
    isCheapest: globalMin !== null && row.currentLowestPrice === globalMin,
    deltaFromCheapest:
      globalMin !== null && row.currentLowestPrice !== null
        ? Math.round((row.currentLowestPrice - globalMin) * 100) / 100
        : null,
  }));
}