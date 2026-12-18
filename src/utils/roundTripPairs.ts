import { IgnoredItineraryRule, PriceHistory, RouteItinerary, TimeFormat } from '@/types';
import { parseItineraryMetadata } from './flightHelpers';
import { projectHistoryExcludingIgnored } from './ignoredItineraries';
import { buildRoundTripSlices, ItinerarySlice } from './itinerarySlices';
import { formatScheduleTime, normalizeScheduleTime } from './scheduleTime';

export interface RoundTripSelection {
  outbound: string | null;
  inbound: string | null;
}

export interface RoundTripOption {
  key: string;
  departureTime: string | null;
  route: string;
  flights: string[];
  stopsLabel: string | null;
  lowestPrice: number;
}

export const EMPTY_ROUND_TRIP_SELECTION: RoundTripSelection = { outbound: null, inbound: null };

/** Same airports and times means the same departure, so codeshares of one plane share a key. */
function buildSliceKey(slice: ItinerarySlice): string {
  const route = `${slice.origin || ''}-${slice.destination || ''}`;
  const departure = normalizeScheduleTime(slice.departureTime);
  if (!departure) return `${route}|${slice.airline}${slice.flightNumber || ''}`;
  return `${route}|${departure}|${normalizeScheduleTime(slice.arrivalTime) || ''}`;
}

export function isRoundTripSelectionActive(selection?: RoundTripSelection | null): boolean {
  return Boolean(selection && (selection.outbound || selection.inbound));
}

export function matchesRoundTripSelection(it: RouteItinerary, selection?: RoundTripSelection | null): boolean {
  if (!selection || !isRoundTripSelectionActive(selection)) return true;
  const [out, ret] = buildRoundTripSlices(it);
  if (!out || !ret) return false;
  return (
    (!selection.outbound || buildSliceKey(out) === selection.outbound) &&
    (!selection.inbound || buildSliceKey(ret) === selection.inbound)
  );
}

/** Returns the paired itineraries of the newest successful check, without ignored flights. */
export function getLatestRoundTripPairs(
  history: PriceHistory[],
  ignoredRules?: string | IgnoredItineraryRule[] | null
): RouteItinerary[] {
  const latest = projectHistoryExcludingIgnored(history, ignoredRules)
    .filter((h) => h.price > 0 && (h.status === 'Success' || h.status === 'Booked'))
    .reduce<PriceHistory | null>(
      (best, h) => (!best || new Date(h.checkedAt).getTime() >= new Date(best.checkedAt).getTime() ? h : best),
      null
    );
  if (!latest) return [];
  return parseItineraryMetadata(latest.metadata).filter(
    (it) => typeof it.price === 'number' && it.price > 0 && buildRoundTripSlices(it).length > 0
  );
}

/** Lists one direction's departures, limited to those sold with the choice made for the other direction. */
export function buildRoundTripOptions(
  pairs: RouteItinerary[],
  direction: keyof RoundTripSelection,
  selection: RoundTripSelection
): RoundTripOption[] {
  const options = new Map<string, RoundTripOption>();
  const otherChoice = { ...selection, [direction]: null };
  const compatible = pairs
    .filter((it) => matchesRoundTripSelection(it, otherChoice))
    .sort((a, b) => a.price - b.price);

  for (const it of compatible) {
    const slice = buildRoundTripSlices(it)[direction === 'outbound' ? 0 : 1];
    const key = buildSliceKey(slice);
    const flight = `${slice.airline} ${slice.flightNumber || ''}`.trim();
    const existing = options.get(key);
    if (existing) {
      if (flight && !existing.flights.includes(flight)) existing.flights.push(flight);
      continue;
    }
    options.set(key, {
      key,
      departureTime: normalizeScheduleTime(slice.departureTime),
      route: slice.origin && slice.destination ? `${slice.origin}→${slice.destination}` : '',
      flights: flight ? [flight] : [],
      stopsLabel: slice.stopsLabel,
      lowestPrice: it.price,
    });
  }

  return Array.from(options.values()).sort((a, b) =>
    (a.departureTime || '99:99').localeCompare(b.departureTime || '99:99')
  );
}

/** Drops choices that the newest check no longer offers, keeping the outbound when only the pairing is gone. */
export function resolveRoundTripSelection(
  pairs: RouteItinerary[],
  selection: RoundTripSelection
): RoundTripSelection {
  const sold = (candidate: RoundTripSelection) => pairs.some((it) => matchesRoundTripSelection(it, candidate));
  if (sold(selection)) return selection;
  const outboundOnly = { outbound: selection.outbound, inbound: null };
  if (selection.outbound && sold(outboundOnly)) return outboundOnly;
  const inboundOnly = { outbound: null, inbound: selection.inbound };
  if (selection.inbound && sold(inboundOnly)) return inboundOnly;
  return EMPTY_ROUND_TRIP_SELECTION;
}

/** Scopes each check to the selected pairs; checks that never offered them are left out. */
export function filterHistoryForRoundTrip(
  history: PriceHistory[],
  selection?: RoundTripSelection | null
): PriceHistory[] {
  if (!isRoundTripSelectionActive(selection)) return history;
  return history.flatMap((record) => {
    const matching = parseItineraryMetadata(record.metadata).filter((it) => matchesRoundTripSelection(it, selection));
    return matching.length > 0 ? [{ ...record, metadata: JSON.stringify(matching) }] : [];
  });
}

export function formatRoundTripOption(option: RoundTripOption, price: string, timeFormat: TimeFormat = '12h'): string {
  const flights = option.flights.slice(0, 2).join(' / ');
  const stops = option.stopsLabel === 'Nonstop' ? null : option.stopsLabel;
  const head = [formatScheduleTime(option.departureTime, timeFormat), option.route].filter(Boolean).join(' ');
  return [head, flights, stops, `from ${price}`].filter(Boolean).join(' · ');
}
