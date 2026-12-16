import { Flight, Settings } from '@/types';

/**
 * Shallow-compares two flat SQLite Flight rows across all fields.
 */
export function areFlightRowsEqual(a: Flight, b: Flight): boolean {
  if (a === b) return true;
  const keysA = Object.keys(a) as Array<keyof Flight>;
  const keysB = Object.keys(b) as Array<keyof Flight>;
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

/**
 * Reconciles an incoming flights list against the previous list while reusing
 * unchanged Flight object references so React.memo cards skip re-rendering
 * whenever an unrelated flight or quota counter changes.
 */
export function reconcileFlightsList(prev: Flight[], next: Flight[]): Flight[] {
  if (prev.length === 0) return next;

  const prevById = new Map<number, Flight>();
  for (const flight of prev) {
    prevById.set(flight.id, flight);
  }

  let anyChanged = prev.length !== next.length;
  const merged: Flight[] = new Array(next.length);

  for (let i = 0; i < next.length; i++) {
    const incoming = next[i];
    const existing = prevById.get(incoming.id);
    if (existing && areFlightRowsEqual(existing, incoming)) {
      merged[i] = existing;
      if (!anyChanged && prev[i] !== existing) {
        anyChanged = true;
      }
    } else {
      merged[i] = incoming;
      anyChanged = true;
    }
  }

  return anyChanged ? merged : prev;
}

/**
 * Compares only the Settings fields that affect FlightCard and CondensedFlightRow
 * rendering so unrelated quota usage increments do not invalidate card memoization.
 */
export function areCardDisplaySettingsEqual(
  a?: Settings | null,
  b?: Settings | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.currency === b.currency &&
    a.timeFormat === b.timeFormat &&
    a.minDropDollar === b.minDropDollar &&
    a.minDropPercent === b.minDropPercent &&
    a.minIncreaseDollar === b.minIncreaseDollar &&
    a.minIncreasePercent === b.minIncreasePercent
  );
}