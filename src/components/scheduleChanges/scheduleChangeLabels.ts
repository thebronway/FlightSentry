import type { ScheduleAlert, ScheduleEntry } from '@/types';
import { formatScheduleTime } from '@/utils/scheduleTime';

export type TimeFormat = '12h' | '24h';

export const flightLabel = (e: ScheduleEntry) => `${e.airline} ${e.flightNumber}`;

export function timesLabel(e: ScheduleEntry, timeFormat: TimeFormat): string {
  const dep = formatScheduleTime(e.departureTime, timeFormat) || '?';
  const arr = formatScheduleTime(e.arrivalTime, timeFormat);
  return arr ? `${dep} → ${arr}` : dep;
}

export function sameEntry(a: ScheduleEntry | null, b: ScheduleEntry | null): boolean {
  return Boolean(a && b && a.airline === b.airline && a.flightNumber === b.flightNumber);
}

export function pendingAlertTitle(alert: ScheduleAlert, timeFormat: TimeFormat): string {
  const prev = flightLabel(alert.previous);
  if (alert.kind === 'renumbered' && alert.suggestion) {
    return `${prev} appears to be renumbered ${flightLabel(alert.suggestion)}`;
  }
  if (alert.kind === 'retimed' && alert.suggestion) {
    return `${prev} now leaves at ${formatScheduleTime(alert.suggestion.departureTime, timeFormat)}`;
  }
  return `${prev} is no longer listed`;
}

/** One line describing a handled alert, for the change log. */
export function resolvedAlertLabel(alert: ScheduleAlert, timeFormat: TimeFormat): string {
  const prev = flightLabel(alert.previous);
  const next = alert.suggestion ? flightLabel(alert.suggestion) : null;
  if (alert.state === 'email_applied') return `${prev}: updated from the airline's email`;
  switch (alert.kind) {
    case 'ignore_moved':
      return alert.state === 'applied'
        ? `${prev} renumbered ${next}: now also ignored`
        : `Stopped ignoring ${next} (was ${prev})`;
    case 'retimed':
      return alert.state === 'accepted' && alert.suggestion
        ? `${prev} times changed: ${timesLabel(alert.previous, timeFormat)} to ${timesLabel(alert.suggestion, timeFormat)}`
        : `Dismissed new times for ${prev}`;
    default:
      if (alert.state === 'accepted' && next) return `Switched from ${prev} to ${next}`;
      if (alert.state === 'cleared') return `${prev} is listed again`;
      return alert.kind === 'renumbered' ? `Dismissed renumber of ${prev}` : `Dismissed: ${prev} not listed`;
  }
}
