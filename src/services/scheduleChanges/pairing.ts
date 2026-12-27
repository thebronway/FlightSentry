import type { ScheduleEntry } from '../../types';
import { scheduleEntryKey, scheduleGroupKey, scheduleMinutes } from './entries';

/** How far a replacement flight's departure may move from the flight it replaces. */
export const SUCCESSOR_WINDOW_MINUTES = 90;
const MAX_OPTIONS = 5;

function departureGap(a: ScheduleEntry, b: ScheduleEntry): number {
  const am = scheduleMinutes(a.departureTime);
  const bm = scheduleMinutes(b.departureTime);
  return am === null || bm === null ? Number.POSITIVE_INFINITY : Math.abs(am - bm);
}

function arrivalGap(a: ScheduleEntry, b: ScheduleEntry): number {
  const am = scheduleMinutes(a.arrivalTime);
  const bm = scheduleMinutes(b.arrivalTime);
  return am === null || bm === null ? Number.POSITIVE_INFINITY : Math.abs(am - bm);
}

/**
 * Pairs flights that left the list with flights that joined it, per airline and airports.
 * The closest departure pairs first and each flight is used once, so when two flights are
 * renumbered or one is cancelled, the nearest-time flight is not wrongly given to both.
 * Returns each disappeared flight's replacement, or null when none is within the window.
 */
export function pairScheduleChanges(
  baseline: ScheduleEntry[],
  current: ScheduleEntry[],
  windowMinutes: number = SUCCESSOR_WINDOW_MINUTES
): Map<string, ScheduleEntry | null> {
  const baselineKeys = new Set(baseline.map(scheduleEntryKey));
  const currentKeys = new Set(current.map(scheduleEntryKey));
  const disappeared = baseline.filter((e) => !currentKeys.has(scheduleEntryKey(e)));
  const appeared = current.filter((e) => !baselineKeys.has(scheduleEntryKey(e)));

  const candidates: Array<{ from: ScheduleEntry; to: ScheduleEntry; dep: number; arr: number }> = [];
  for (const from of disappeared) {
    for (const to of appeared) {
      if (scheduleGroupKey(from) !== scheduleGroupKey(to) || from.stops !== to.stops) continue;
      const dep = departureGap(from, to);
      if (dep <= windowMinutes) candidates.push({ from, to, dep, arr: arrivalGap(from, to) });
    }
  }
  candidates.sort((a, b) => a.dep - b.dep || a.arr - b.arr);

  const result = new Map<string, ScheduleEntry | null>();
  for (const from of disappeared) result.set(scheduleEntryKey(from), null);
  const used = new Set<string>();
  for (const { from, to } of candidates) {
    const fromKey = scheduleEntryKey(from);
    const toKey = scheduleEntryKey(to);
    if (result.get(fromKey) || used.has(toKey)) continue;
    result.set(fromKey, to);
    used.add(toKey);
  }
  return result;
}

/** The flight's entry in a list, or null. */
export function findEntry(list: ScheduleEntry[], target: ScheduleEntry): ScheduleEntry | null {
  const key = scheduleEntryKey(target);
  return list.find((e) => scheduleEntryKey(e) === key) ?? null;
}

/** True when the same flight now leaves or arrives at a different time. */
export function isRetimed(previous: ScheduleEntry, current: ScheduleEntry): boolean {
  return (
    previous.departureTime !== current.departureTime ||
    (previous.arrivalTime !== null &&
      current.arrivalTime !== null &&
      previous.arrivalTime !== current.arrivalTime)
  );
}

/** The same airline's flights closest in departure time, for the user to choose from. */
export function nearbyOptions(previous: ScheduleEntry, current: ScheduleEntry[]): ScheduleEntry[] {
  return current
    .filter((e) => e.airline === previous.airline && e.stops <= Math.max(previous.stops, 0))
    .filter((e) => scheduleEntryKey(e) !== scheduleEntryKey(previous))
    .map((e) => ({ e, gap: departureGap(previous, e) }))
    .filter(({ gap }) => Number.isFinite(gap))
    .sort((a, b) => a.gap - b.gap)
    .slice(0, MAX_OPTIONS)
    .map(({ e }) => e);
}
