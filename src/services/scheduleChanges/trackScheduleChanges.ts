import type { Flight, IgnoredItineraryRule, ScheduleAlert, ScheduleEntry } from '../../types';
import type { DataSourceResult } from '../providers/datasource';
import { flightDb } from '../../db/flights';
import { scheduleAlertsDb, scheduleBaselinesDb } from '../../db/scheduleChanges';
import { cleanFlightNumber, normalizeAirlineCode } from '../../utils/airline';
import { addIgnoredRule, buildIgnoredRuleKey, parseIgnoredItineraries } from '../../utils/ignoredItineraries';
import { hasDifferentReturnAirports } from '../../utils/returnAirports';
import { scheduleEntryKey, toScheduleEntries } from './entries';
import { findEntry, isRetimed, nearbyOptions, pairScheduleChanges } from './pairing';

/** Full-list checks in a row without the tracked flight before the user is told. */
export const SCHEDULE_MISS_THRESHOLD = 2;

const MISSING_KINDS = new Set<ScheduleAlert['kind']>(['renumbered', 'not_listed']);

export interface ScheduleTrackingOutcome {
  flight: Flight; // With any moved ignore rules applied
  ignoreRulesChanged: boolean;
  notifyAlertIds: number[]; // New alerts, or alerts that now name a replacement
}

function trackedTarget(flight: Flight): { airline: string; flightNumber: string } | null {
  if (flight.searchMode !== 'FlightNumber' || !flight.flightNumber) return null;
  const airline = normalizeAirlineCode(flight.airline || '', flight.flightNumber);
  const flightNumber = cleanFlightNumber(flight.flightNumber, airline);
  return airline && airline !== 'UN' && flightNumber ? { airline, flightNumber } : null;
}

function buildWatchKey(flight: Flight, target: ReturnType<typeof trackedTarget>): string {
  return [
    flight.searchMode,
    target ? `${target.airline}${target.flightNumber}` : 'route',
    flight.origin || '',
    flight.destination || '',
    flight.departureDate,
    // Added only when set, so existing baselines stay valid
    ...(hasDifferentReturnAirports(flight) ? [flight.returnOrigin || '', flight.returnDestination || ''] : []),
  ].join('|');
}

function findByNumber(list: ScheduleEntry[], airline: string, flightNumber: string): ScheduleEntry[] {
  return list.filter((e) => e.airline === airline && e.flightNumber === flightNumber);
}

/** The baseline entry an ignore rule refers to, when it can be pinned to one flight. */
function ruleEntry(rule: IgnoredItineraryRule, baseline: ScheduleEntry[]): ScheduleEntry | null {
  const matches = findByNumber(baseline, rule.airline, rule.flightNumber).filter(
    (e) =>
      (!rule.origin || e.origin === rule.origin) &&
      (!rule.destination || e.destination === rule.destination)
  );
  return matches.length === 1 ? matches[0] : null;
}

function sameFlight(a: ScheduleEntry | null, b: ScheduleEntry | null): boolean {
  if (!a || !b) return a === b;
  return scheduleEntryKey(a) === scheduleEntryKey(b);
}

function sameSchedule(a: ScheduleEntry | null, b: ScheduleEntry | null): boolean {
  return sameFlight(a, b) && a?.departureTime === b?.departureTime && a?.arrivalTime === b?.arrivalTime;
}

function clearMissingAlerts(flightId: number): void {
  for (const alert of scheduleAlertsDb.getByFlightId(flightId)) {
    if (alert.state === 'pending' && MISSING_KINDS.has(alert.kind)) {
      scheduleAlertsDb.resolve(alert.id, 'cleared');
    }
  }
}

function raiseMissing(
  flightId: number,
  previous: ScheduleEntry,
  successor: ScheduleEntry | null,
  options: ScheduleEntry[],
  missCount: number
): number | null {
  const kind = successor ? 'renumbered' : 'not_listed';
  const alerts = scheduleAlertsDb.getByFlightId(flightId);
  const pending = alerts.find((a) => a.state === 'pending' && MISSING_KINDS.has(a.kind));
  if (pending) {
    scheduleAlertsDb.refresh(pending.id, { kind, suggestion: successor, options, missCount });
    return successor && !sameFlight(pending.suggestion, successor) ? pending.id : null;
  }
  // A dismissed alert stays quiet until something about the change is new.
  const last = alerts.find((a) => MISSING_KINDS.has(a.kind));
  if (
    last?.state === 'dismissed' &&
    last.kind === kind &&
    sameFlight(last.previous, previous) &&
    sameFlight(last.suggestion, successor)
  ) {
    return null;
  }
  return scheduleAlertsDb.insert({ flightId, kind, previous, suggestion: successor, options, missCount, state: 'pending' });
}

function raiseRetimed(flightId: number, previous: ScheduleEntry, current: ScheduleEntry): number | null {
  const alerts = scheduleAlertsDb.getByFlightId(flightId).filter((a) => a.kind === 'retimed');
  const pending = alerts.find((a) => a.state === 'pending');
  if (pending) {
    scheduleAlertsDb.refresh(pending.id, { kind: 'retimed', suggestion: current, options: [], missCount: 0 });
    return null;
  }
  if (alerts[0]?.state === 'dismissed' && sameSchedule(alerts[0].suggestion, current)) return null;
  return scheduleAlertsDb.insert({ flightId, kind: 'retimed', previous, suggestion: current, options: [], missCount: 0, state: 'pending' });
}

/**
 * Ignored flights are saved by number. When one is renumbered, also ignore its replacement,
 * so it does not come back as the lowest price. The old rule stays in case the flight returns.
 */
function moveIgnoreRules(
  flight: Flight,
  baseline: ScheduleEntry[],
  pairs: Map<string, ScheduleEntry | null>
): IgnoredItineraryRule[] | null {
  let rules = parseIgnoredItineraries(flight.ignoredItineraries);
  let changed = false;
  // Moves the user undid are not made again.
  const undone = scheduleAlertsDb
    .getByFlightId(flight.id)
    .filter((a) => a.kind === 'ignore_moved' && a.state === 'dismissed');
  for (const rule of [...rules]) {
    const previous = ruleEntry(rule, baseline);
    const successor = previous ? pairs.get(scheduleEntryKey(previous)) : null;
    if (!previous || !successor) continue;
    if (undone.some((a) => sameFlight(a.previous, previous) && sameFlight(a.suggestion, successor))) continue;

    const next = addIgnoredRule(rules, {
      airline: successor.airline,
      flightNumber: successor.flightNumber,
      origin: successor.origin,
      destination: successor.destination,
      ...(rule.label ? { label: rule.label } : {}),
    });
    const addedKey = buildIgnoredRuleKey({ ...successor });
    if (next.length === rules.length || !next.some((r) => buildIgnoredRuleKey(r) === addedKey)) continue;

    rules = next;
    changed = true;
    scheduleAlertsDb.insert({
      flightId: flight.id,
      kind: 'ignore_moved',
      previous,
      suggestion: successor,
      options: [],
      missCount: 0,
      state: 'applied',
    });
  }
  return changed ? rules : null;
}

/**
 * Compares this check's full flight list with the last one in which the watched flights were
 * found. Runs only on full lists (`result.scheduleList`); other checks can only reset the
 * miss count, since a partial list proves nothing.
 */
export function trackScheduleChanges(flight: Flight, result: DataSourceResult): ScheduleTrackingOutcome {
  const unchanged: ScheduleTrackingOutcome = { flight, ignoreRulesChanged: false, notifyAlertIds: [] };
  const target = trackedTarget(flight);
  if (flight.searchMode === 'FlightNumber' && !target) return unchanged;

  const watchKey = buildWatchKey(flight, target);
  const stored = scheduleBaselinesDb.get(flight.id);
  const baseline = stored && stored.watchKey === watchKey ? stored : null;

  if (!result.scheduleList) {
    if (result.status === 'Success' && baseline && baseline.missCount > 0) {
      scheduleBaselinesDb.setMissCount(flight.id, 0);
      clearMissingAlerts(flight.id);
    }
    return unchanged;
  }

  const current = toScheduleEntries(result.scheduleList);
  const pairs = baseline ? pairScheduleChanges(baseline.entries, current) : new Map();

  let outcome = unchanged;
  const movedRules = baseline ? moveIgnoreRules(flight, baseline.entries, pairs) : null;
  if (movedRules) {
    const ignoredItineraries = JSON.stringify(movedRules);
    flightDb.update(flight.id, { ignoredItineraries });
    outcome = { flight: { ...flight, ignoredItineraries }, ignoreRulesChanged: true, notifyAlertIds: [] };
  }

  const keptAirlines = new Set(
    parseIgnoredItineraries(outcome.flight.ignoredItineraries).map((r) => r.airline)
  );
  if (target) keptAirlines.add(target.airline);
  const saveBaseline = () =>
    scheduleBaselinesDb.save({
      flightId: flight.id,
      watchKey,
      entries: current.filter((e) => keptAirlines.has(e.airline)),
      missCount: 0,
    });

  if (!target) {
    saveBaseline();
    return outcome;
  }

  const tracked = findByNumber(current, target.airline, target.flightNumber)[0] ?? null;
  if (tracked) {
    const previous = baseline ? findEntry(baseline.entries, tracked) : null;
    if (previous && flight.status === 'Booked' && isRetimed(previous, tracked)) {
      const alertId = raiseRetimed(flight.id, previous, tracked);
      if (alertId) outcome.notifyAlertIds.push(alertId);
    }
    clearMissingAlerts(flight.id);
    saveBaseline();
    return outcome;
  }

  if (!result.notListed) {
    // Found by the targeted lookup rather than in the full list.
    if (result.status === 'Success' && baseline && baseline.missCount > 0) {
      scheduleBaselinesDb.setMissCount(flight.id, 0);
      clearMissingAlerts(flight.id);
    }
    return outcome;
  }

  // Not listed: keep the baseline from when the flight was last found, and count the miss.
  if (!baseline) return outcome;
  const previous = findByNumber(baseline.entries, target.airline, target.flightNumber)[0];
  if (!previous) return outcome;

  const missCount = baseline.missCount + 1;
  scheduleBaselinesDb.setMissCount(flight.id, missCount);
  if (missCount >= SCHEDULE_MISS_THRESHOLD) {
    const alertId = raiseMissing(
      flight.id,
      previous,
      pairs.get(scheduleEntryKey(previous)) ?? null,
      nearbyOptions(previous, current),
      missCount
    );
    if (alertId) outcome.notifyAlertIds.push(alertId);
  }
  return outcome;
}
