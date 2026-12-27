import type { Flight, ScheduleAlert, ScheduleEntry } from '@/types';
import { formatCurrency } from '@/utils/format';
import { getAirlineName } from '@/utils/airline';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { escapeHtml, resolveBaseUrl } from './shared';

export interface ScheduleChangeAlertPayload {
  title: string;
  body: string;
  htmlBody: string;
}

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
): ScheduleChangeAlertPayload {
  const currency = options.currency || 'USD';
  const timeFormat = options.timeFormat || '12h';
  const historyUrl = `${resolveBaseUrl(options.appBaseUrl)}/dashboard/flights/${flight.id}`;
  const airlineName = getAirlineName(alert.previous.airline);
  const isBooked = flight.status === 'Booked';
  const summary = headline(alert, timeFormat);

  const title = `FlightSentry Schedule Change: ${summary} (${flight.departureDate})`;

  const lines: string[] = [];
  lines.push(`**Was:** ${optionLabel({ ...alert.previous, price: null }, timeFormat, currency)} (${airlineName})`);
  if (alert.suggestion) {
    lines.push(`**${alert.kind === 'retimed' ? 'Now' : 'Replacement'}:** ${optionLabel(alert.suggestion, timeFormat, currency)}`);
  }
  if (alert.kind === 'not_listed') {
    lines.push(`Google Flights has not listed this flight for ${alert.missCount} checks in a row. It may be cancelled.`);
  }
  const shownOptions = alert.kind === 'retimed' ? [] : alert.options.slice(0, 3);
  const note = isBooked
    ? 'This is a booked flight. A schedule change may let you change or cancel for free: check with the airline.'
    : 'Open FlightSentry to switch to another flight, stop tracking or dismiss.';

  let body = `**${summary}**\n\n`;
  body += `**Date:** ${flight.departureDate}${flight.pnr ? ` · **PNR:** ${flight.pnr}` : ''}\n`;
  body += lines.join('\n') + '\n';
  if (shownOptions.length > 0) {
    body += `\n**Nearest ${airlineName} flights:**\n`;
    body += shownOptions.map((o) => `• ${optionLabel(o, timeFormat, currency)}`).join('\n') + '\n';
  }
  body += `\n${note}\n\n📊 [Review in FlightSentry](${historyUrl})`;

  let htmlBody = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">`;
  htmlBody += `<h2 style="color: #0f172a; margin-bottom: 4px;">${escapeHtml(summary)}</h2>`;
  htmlBody += `<p style="font-size: 16px; margin-top: 0; color: #475569;"><strong>${escapeHtml(flight.departureDate)}</strong>${flight.pnr ? ` &middot; PNR ${escapeHtml(flight.pnr)}` : ''}</p>`;
  htmlBody += `<div style="background-color: #f1f5f9; padding: 14px 18px; border-radius: 8px; margin-bottom: 20px;">`;
  for (const line of lines) {
    const html = escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    htmlBody += `<p style="margin: 4px 0;">${html}</p>`;
  }
  htmlBody += `</div>`;
  if (shownOptions.length > 0) {
    htmlBody += `<p style="margin: 0 0 6px; font-weight: 600;">Nearest ${escapeHtml(airlineName)} flights</p><ul style="margin-top: 0;">`;
    htmlBody += shownOptions.map((o) => `<li>${escapeHtml(optionLabel(o, timeFormat, currency))}</li>`).join('');
    htmlBody += `</ul>`;
  }
  htmlBody += `<p style="color: #475569;">${escapeHtml(note)}</p>`;
  htmlBody += `<p style="margin-top: 24px;"><a href="${escapeHtml(historyUrl)}" style="background-color: #0284c7; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">Review in FlightSentry</a></p>`;
  htmlBody += `</div>`;

  return { title, body, htmlBody };
}
