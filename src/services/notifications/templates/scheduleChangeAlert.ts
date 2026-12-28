import type { Flight, ScheduleAlert, ScheduleEntry } from '@/types';
import { formatCurrency } from '@/utils/format';
import { getAirlineName } from '@/utils/airline';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { AlertPayload, AlertRow, renderAlert } from './alertLayout';
import { formatAlertDate, MISSING_APP_URL_NOTE, resolveBaseUrl } from './shared';

type TimeFormat = '12h' | '24h';

const flightLabel = (e: ScheduleEntry) => `${e.airline} ${e.flightNumber}`;

function timesLabel(e: ScheduleEntry, timeFormat: TimeFormat): string {
  const dep = formatScheduleTime(e.departureTime, timeFormat) || '?';
  const arr = formatScheduleTime(e.arrivalTime, timeFormat);
  return `${e.origin} ${dep} → ${e.destination}${arr ? ` ${arr}` : ''}`;
}

function optionLabel(e: ScheduleEntry, timeFormat: TimeFormat, currency: string): string {
  const price = e.price !== null ? ` · ${formatCurrency(e.price, currency)}` : '';
  return `${flightLabel(e)} · ${timesLabel(e, timeFormat)}${price}`;
}

function headline(alert: ScheduleAlert, timeFormat: TimeFormat): string {
  const prev = flightLabel(alert.previous);
  if (alert.kind === 'renumbered' && alert.suggestion) {
    return `${prev} appears to be renumbered ${flightLabel(alert.suggestion)}`;
  }
  if (alert.kind === 'retimed' && alert.suggestion) {
    return `${prev} now leaves at ${formatScheduleTime(alert.suggestion.departureTime, timeFormat)}`;
  }
  return `${prev} is no longer listed`;
}

export function formatScheduleChangeAlert(
  flight: Flight,
  alert: ScheduleAlert,
  options: { appBaseUrl?: string | null; currency?: string; timeFormat?: TimeFormat }
): AlertPayload {
  const currency = options.currency || 'USD';
  const timeFormat = options.timeFormat || '12h';
  const baseUrl = resolveBaseUrl(options.appBaseUrl);
  const airlineName = getAirlineName(alert.previous.airline);
  const summary = headline(alert, timeFormat);

  const rows: AlertRow[] = [];
  if (flight.pnr) rows.push({ label: 'Confirmation', value: flight.pnr });
  rows.push({ label: 'Was', value: `${optionLabel({ ...alert.previous, price: null }, timeFormat, currency)} (${airlineName})` });
  if (alert.suggestion) {
    rows.push({
      label: alert.kind === 'retimed' ? 'Now' : 'Replacement',
      value: optionLabel(alert.suggestion, timeFormat, currency),
    });
  }

  const shownOptions = alert.kind === 'retimed' ? [] : alert.options.slice(0, 3);

  return renderAlert({
    subject: `FlightSentry Schedule Change: ${summary} (${flight.departureDate})`,
    tone: 'warning',
    label: 'Schedule Change',
    heading: summary,
    subheading: formatAlertDate(flight.departureDate),
    intro:
      alert.kind === 'not_listed'
        ? `Google Flights has not listed this flight for ${alert.missCount} checks in a row. It may be cancelled.`
        : undefined,
    sections: [{ rows }],
    list:
      shownOptions.length > 0
        ? {
            title: `Nearest ${airlineName} flights`,
            items: shownOptions.map((o) => ({
              name: flightLabel(o),
              detail: timesLabel(o, timeFormat),
              value: o.price !== null ? formatCurrency(o.price, currency) : undefined,
            })),
          }
        : undefined,
    note:
      flight.status === 'Booked'
        ? 'This is a booked flight. A schedule change may let you change or cancel for free: check with the airline.'
        : 'Open FlightSentry to switch to another flight, stop tracking or dismiss.',
    actions: baseUrl
      ? [{ label: 'Review in FlightSentry', url: `${baseUrl}/dashboard/flights/${flight.id}`, primary: true }]
      : [],
    footer: baseUrl ? undefined : MISSING_APP_URL_NOTE,
  });
}
