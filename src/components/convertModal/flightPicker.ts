import { getAirlineName } from '@/utils/airlineThemes';
import { normalizeScheduleTime } from '@/utils/scheduleTime';
import type { ConvertCandidateFlight } from './monitoredCandidates';

export type StopsFilter = 'all' | 'nonstop' | 'one' | 'multiple';
export type PickerSort = 'price' | 'departure' | 'duration';

export interface PickerFilters {
  query: string;
  stops: StopsFilter;
  date: string; // 'all' or YYYY-MM-DD
  sort: PickerSort;
}

export const DEFAULT_PICKER_FILTERS: PickerFilters = { query: '', stops: 'all', date: 'all', sort: 'price' };

interface SearchableFlights {
  numbers: Array<{ airline: string; flightNumber: string }>;
  airports: string[];
  airlineNames: string[];
}

function collectSearchable({ itinerary: it, airline, flightNumber }: ConvertCandidateFlight): SearchableFlights {
  const legs = [...(it.legs ?? []), ...(it.returnLegs ?? [])];
  const numbers = [
    { airline, flightNumber: flightNumber || '' },
    { airline: it.airline, flightNumber: it.flightNumber || '' },
    { airline: it.returnAirline || '', flightNumber: it.returnFlightNumber || '' },
    ...legs,
  ].map((f) => ({ airline: (f.airline || '').toUpperCase(), flightNumber: String(f.flightNumber || '') }));
  return {
    numbers,
    airports: [
      it.origin, it.destination, it.returnOrigin, it.returnDestination,
      ...(it.layoverAirports ?? []), ...(it.returnLayoverAirports ?? []),
      ...legs.flatMap((l) => [l.origin, l.destination]),
    ].map((code) => (code || '').toUpperCase()),
    airlineNames: numbers.filter((f) => f.airline).map((f) => getAirlineName(f.airline).toUpperCase()),
  };
}

function matchesTerm(term: string, { numbers, airports, airlineNames }: SearchableFlights): boolean {
  if (/^\d+$/.test(term)) return numbers.some((f) => f.flightNumber.startsWith(term));
  const flight = term.match(/^([A-Z0-9]{2})(\d+)$/);
  if (flight && numbers.some((f) => f.airline === flight[1] && f.flightNumber.startsWith(flight[2]))) return true;
  return (
    numbers.some((f) => f.airline === term) ||
    airports.some((code) => code.startsWith(term)) ||
    airlineNames.some((name) => name.includes(term))
  );
}

/** Every search term must match a flight number, airline or airport somewhere in the trip. */
export function matchesFlightQuery(candidate: ConvertCandidateFlight, query: string): boolean {
  const terms = query
    .toUpperCase()
    .replace(/\b([A-Z][A-Z0-9]|[0-9][A-Z])\s+(\d+)\b/g, '$1$2') // "DL 1" names one flight
    .split(/[\s,]+/)
    .filter(Boolean);
  if (terms.length === 0) return true;
  const searchable = collectSearchable(candidate);
  return terms.every((term) => matchesTerm(term, searchable));
}

function matchesStops(stops: number, filter: StopsFilter): boolean {
  if (filter === 'nonstop') return stops === 0;
  if (filter === 'one') return stops === 1;
  if (filter === 'multiple') return stops >= 2;
  return true;
}

function departureSortKey(c: ConvertCandidateFlight): string {
  const time = normalizeScheduleTime(c.itinerary.departureTime || c.itinerary.legs?.[0]?.departureTime);
  return `${c.departureDate ?? '9999'} ${time ?? '99:99'}`;
}

function totalDuration({ itinerary: it }: ConvertCandidateFlight): number {
  return it.durationMinutes ? it.durationMinutes + (it.returnDurationMinutes ?? 0) : Number.MAX_SAFE_INTEGER;
}

export function filterCandidates(candidates: ConvertCandidateFlight[], filters: PickerFilters): ConvertCandidateFlight[] {
  const compare: Record<PickerSort, (a: ConvertCandidateFlight, b: ConvertCandidateFlight) => number> = {
    price: () => 0,
    departure: (a, b) => departureSortKey(a).localeCompare(departureSortKey(b)),
    duration: (a, b) => totalDuration(a) - totalDuration(b),
  };
  return candidates
    .filter(
      (c) =>
        matchesStops(c.stops, filters.stops) &&
        (filters.date === 'all' || c.departureDate === filters.date) &&
        matchesFlightQuery(c, filters.query)
    )
    .sort((a, b) => compare[filters.sort](a, b) || a.price - b.price);
}
