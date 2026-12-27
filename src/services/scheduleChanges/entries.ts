import type { RouteItinerary, ScheduleEntry } from '../../types';
import { cleanFlightNumber, normalizeAirlineCode } from '../../utils/airline';

const SCHEDULE_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/;

/** Minutes since the epoch for a local `YYYY-MM-DD HH:MM` time, or null when unparseable. */
export function scheduleMinutes(time: string | null | undefined): number | null {
  const m = SCHEDULE_TIME.exec(time || '');
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
}

/** Airline and airports: entries are only compared within the same group. */
export function scheduleGroupKey(entry: Pick<ScheduleEntry, 'airline' | 'origin' | 'destination'>): string {
  return `${entry.airline}|${entry.origin}|${entry.destination}`;
}

export function scheduleEntryKey(entry: Pick<ScheduleEntry, 'airline' | 'flightNumber' | 'origin' | 'destination'>): string {
  return `${scheduleGroupKey(entry)}|${entry.flightNumber}`;
}

/**
 * Compact entries for itineraries flown under one flight number. Connections are left out:
 * Google does not list every connection, so their absence proves nothing.
 */
export function toScheduleEntries(itineraries: RouteItinerary[]): ScheduleEntry[] {
  const byKey = new Map<string, ScheduleEntry>();
  for (const it of itineraries) {
    if (Array.isArray(it.legs) && it.legs.length > 1) continue;
    const origin = (it.origin || '').trim().toUpperCase();
    const destination = (it.destination || '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) continue;
    if (scheduleMinutes(it.departureTime) === null) continue;

    const airline = normalizeAirlineCode(it.airline || '', it.flightNumber);
    const flightNumber = cleanFlightNumber(it.flightNumber || '', airline);
    if (!airline || airline === 'UN' || !/^\d{1,5}$/.test(flightNumber)) continue;

    const entry: ScheduleEntry = {
      airline,
      flightNumber,
      origin,
      destination,
      departureTime: it.departureTime!.slice(0, 16).replace('T', ' '),
      arrivalTime: it.arrivalTime ? it.arrivalTime.slice(0, 16).replace('T', ' ') : null,
      stops: typeof it.stops === 'number' ? it.stops : 0,
      price: typeof it.price === 'number' && it.price > 0 ? it.price : null,
    };

    // The same flight can appear at several fares; keep the cheapest.
    const key = scheduleEntryKey(entry);
    const existing = byKey.get(key);
    if (!existing || (entry.price !== null && (existing.price === null || entry.price < existing.price))) {
      byKey.set(key, entry);
    }
  }
  return Array.from(byKey.values());
}
