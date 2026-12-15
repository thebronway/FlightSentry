import { Flight, RouteItinerary } from '@/types';
import { formatCurrency, formatPercent } from '@/utils/format';
import { getAirlineName, getGoogleFlightsUrl } from '@/utils/airline';
import { formatFlexDateSpan, formatShortFlexDate, normalizeDepartureFlexDays, resolveWinningFlexDate } from '@/utils/flexDates';
import { escapeHtml, resolveBaseUrl, extractCompetitorSummaries, renderCompetitorsMarkdown, renderCompetitorsHtml } from './shared';

export interface PriceIncreaseAlertPayload {
  title: string;
  body: string;
  htmlBody: string;
}

export function formatPriceIncreaseAlert(
  flight: Flight,
  newPrice: number,
  details?: {
    airline?: string | null;
    flightNumber?: string | null;
    metadata?: string | null;
    sourceUsed?: string | null;
    itineraries?: RouteItinerary[];
  },
  currency: string = 'USD',
  appBaseUrl?: string | null
): PriceIncreaseAlertPayload {
  const benchmarkPrice = flight.baselinePrice;
  const surgeAmount = newPrice - benchmarkPrice;
  const surgePercent = benchmarkPrice > 0 ? (surgeAmount / benchmarkPrice) * 100 : 0;
  const paxCount = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const carryOnCount = flight.carryOnBags ?? 0;
  const checkedCount = flight.checkedBags ?? 0;
  const travelerParts: string[] = [];
  if (paxCount > 1) travelerParts.push(`${paxCount} Adults`);
  if (carryOnCount > 0) travelerParts.push(`${carryOnCount} Carry-On`);
  if (checkedCount > 0) travelerParts.push(`${checkedCount} Checked`);
  const travelerSummary = travelerParts.join(' · ');

  const leadingAirlineCode = (details?.airline || flight.airline || '').toUpperCase();
  const leadingAirlineName = getAirlineName(leadingAirlineCode);
  const leadingFlightNum = details?.flightNumber || flight.flightNumber || '';
  const flightIdentifier = leadingFlightNum
    ? `${leadingAirlineCode} ${leadingFlightNum}`
    : leadingAirlineName || leadingAirlineCode || 'Route Flight';

  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });
  const winningFlex =
    flexDays > 0
      ? resolveWinningFlexDate({
          ...flight,
          latestMetadata: details?.itineraries
            ? JSON.stringify(details.itineraries)
            : details?.metadata ?? flight.latestMetadata,
        })
      : null;
  const googleFlightsUrl = getGoogleFlightsUrl(
    winningFlex ? { ...flight, departureDate: winningFlex.date } : flight,
    currency
  );
  const flightHistoryUrl = `${resolveBaseUrl(appBaseUrl)}/dashboard/flights/${flight.id}`;

  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const routeArrow = isRoundTrip ? '⇄' : '→';
  const title = `Price Surge Alert: ${flight.origin} ${routeArrow} ${flight.destination} via ${leadingAirlineCode}${leadingFlightNum ? ` #${leadingFlightNum}` : ''} (${formatCurrency(newPrice, currency)})`;

  const sortedCompetitors = extractCompetitorSummaries(
    details?.itineraries,
    details?.metadata,
    flight.ignoredItineraries
  );

  const isFlightNumMode = flight.searchMode === 'FlightNumber' && Boolean(flight.flightNumber);
  const includeAlternatives = isFlightNumMode
    ? flight.monitorRouteAlternatives === 1
    : sortedCompetitors.length > 1;

  // For specific flights, exclude the primary flight from the secondary alternatives table
  const alternativeFlights = isFlightNumMode
    ? sortedCompetitors.filter(c => !(c.code === leadingAirlineCode && c.flightNumber === leadingFlightNum))
    : sortedCompetitors;

  const alternativesHeading = isFlightNumMode
    ? `Alternative Flights on Route (${flight.origin || ''} → ${flight.destination || ''})`
    : 'All Competing Fares (Same Query)';

  // Markdown Body (Discord, Slack, Generic Webhook)
  let body = `⚠️ **Price Surge Alert!**\n\n`;
  body += `Fares on your watched route are climbing. Consider booking soon before prices increase further.\n\n`;
  body += `**Route:** ${flight.origin} ${routeArrow} ${flight.destination}${isRoundTrip ? ' (Round-Trip)' : ''}\n`;
  if (isRoundTrip) {
    const retIdent =
      flight.returnAirline && flight.returnFlightNumber
        ? ` · ${flight.returnAirline} ${flight.returnFlightNumber}`
        : '';
    body += `**OUT:** ${flight.departureDate} · ${flightIdentifier} (${leadingAirlineName})\n`;
    body += `**RET:** ${flight.returnDate}${retIdent}\n`;
  } else {
    body += `**${isFlightNumMode ? 'Tracked Flight' : 'Current Lowest'}:** ${flightIdentifier} (${leadingAirlineName})\n`;
    if (flexDays > 0) {
      body += `**Monitored Window:** ${formatFlexDateSpan(flight.departureDate, flexDays, { direction: flight.departureFlexDirection })}\n`;
      if (winningFlex) {
        body += `**Best Departure Date:** ${formatShortFlexDate(winningFlex.date, { includeWeekday: true })} (${winningFlex.date})\n`;
      }
    } else {
      body += `**Departure Date:** ${flight.departureDate}\n`;
    }
  }
  body += `**Cabin / Fare Tier:** ${flight.cabinClass.replace('_', ' ')} (${flight.fareTier})\n`;
  if (travelerSummary) body += `**Travelers & Bags:** ${travelerSummary}\n`;
  if (details?.sourceUsed) body += `**Data Provider:** ${details.sourceUsed}\n`;
  body += `\n`;
  body += `**Initial Baseline:** ${formatCurrency(benchmarkPrice, currency)}${paxCount > 1 ? '/person' : ''}\n`;
  body += `**New Current Price:** ${formatCurrency(newPrice, currency)}${paxCount > 1 ? `/person (${formatCurrency(newPrice * paxCount, currency)} total for ${paxCount} adults)` : ''}\n`;
  body += `**Price Increase:** +${formatCurrency(surgeAmount * paxCount, currency)} (+${formatPercent(surgePercent)})\n\n`;

  if (includeAlternatives && alternativeFlights.length > 0) {
    body += renderCompetitorsMarkdown(alternativeFlights, currency, alternativesHeading);
  }

  body += `📊 [View Price History in FlightSentry](${flightHistoryUrl}) · 🔗 [Review on Google Flights](${googleFlightsUrl})`;

  // HTML Body (SMTP Email)
  let htmlBody = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">`;
  htmlBody += `<h2 style="color: #b91c1c; margin-bottom: 4px;">⚠️ Price Surge Alert!</h2>`;
  htmlBody += `<p style="font-size: 16px; margin-top: 0; color: #475569;">Fares for <strong>${escapeHtml(flight.origin || '')} ${isRoundTrip ? '&harr;' : '&rarr;'} ${escapeHtml(flight.destination || '')}</strong>${isRoundTrip ? ' (Round-Trip)' : ` on ${escapeHtml(flight.departureDate)}`} are rising.</p>`;
  htmlBody += `<div style="background-color: #fef2f2; border: 1px solid #fecaca; padding: 14px 18px; border-radius: 8px; margin-bottom: 20px;">`;
  if (isRoundTrip) {
    const retIdent =
      flight.returnAirline && flight.returnFlightNumber
        ? ` &middot; ${escapeHtml(flight.returnAirline)} ${escapeHtml(flight.returnFlightNumber)}`
        : '';
    htmlBody += `<p style="margin: 4px 0;"><strong>OUT:</strong> ${escapeHtml(flight.departureDate)} &middot; ${escapeHtml(flightIdentifier)} (${escapeHtml(leadingAirlineName)})</p>`;
    htmlBody += `<p style="margin: 4px 0;"><strong>RET:</strong> ${escapeHtml(flight.returnDate || '')}${retIdent}</p>`;
  } else {
    htmlBody += `<p style="margin: 4px 0;"><strong>${isFlightNumMode ? 'Tracked Flight' : 'Lowest Available Flight'}:</strong> ${escapeHtml(flightIdentifier)} (${escapeHtml(leadingAirlineName)})</p>`;
  }
  htmlBody += `<p style="margin: 4px 0;"><strong>Cabin Class:</strong> ${escapeHtml(flight.cabinClass.replace('_', ' '))} &middot; <strong>Tier:</strong> ${escapeHtml(flight.fareTier)}</p>`;
  if (travelerSummary) htmlBody += `<p style="margin: 4px 0;"><strong>Travelers &amp; Bags:</strong> ${escapeHtml(travelerSummary)}</p>`;
  if (details?.sourceUsed) htmlBody += `<p style="margin: 4px 0; font-size: 12px; color: #64748b;">Verified via ${escapeHtml(details.sourceUsed)}</p>`;
  htmlBody += `</div>`;
  htmlBody += `<div style="border-top: 2px solid #e2e8f0; border-bottom: 2px solid #e2e8f0; padding: 14px 0; margin-bottom: 20px;">`;
  htmlBody += `<table style="width: 100%; border-collapse: collapse;">`;
  htmlBody += `<tr><td style="color: #64748b; padding: 4px 0;">Initial Baseline:</td><td style="text-align: right; font-weight: 600;">${escapeHtml(formatCurrency(benchmarkPrice, currency))}${paxCount > 1 ? '/person' : ''}</td></tr>`;
  htmlBody += `<tr><td style="color: #0f172a; font-size: 18px; font-weight: bold; padding: 4px 0;">New Current Fare:</td><td style="text-align: right; font-size: 20px; font-weight: 800; color: #dc2626;">${escapeHtml(formatCurrency(newPrice, currency))}${paxCount > 1 ? `<span style="display:block;font-size:12px;font-weight:500;color:#64748b;">${escapeHtml(formatCurrency(newPrice * paxCount, currency))} total (${paxCount} adults)</span>` : ''}</td></tr>`;
  htmlBody += `<tr><td style="color: #dc2626; font-weight: 600; padding: 4px 0;">Total Surge:</td><td style="text-align: right; font-weight: 700; color: #dc2626;">+${escapeHtml(formatCurrency(surgeAmount * paxCount, currency))} (+${escapeHtml(formatPercent(surgePercent))})</td></tr>`;
  htmlBody += `</table>`;
  htmlBody += `</div>`;

  if (includeAlternatives && alternativeFlights.length > 0) {
    htmlBody += renderCompetitorsHtml(alternativeFlights, currency, alternativesHeading);
  }

  htmlBody += `<p style="margin-top: 24px;"><a href="${escapeHtml(flightHistoryUrl)}" style="background-color: #0f172a; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block; margin-right: 10px;">View Price History</a><a href="${escapeHtml(googleFlightsUrl)}" style="background-color: #dc2626; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">Lock In Fare on Google Flights</a></p>`;
  htmlBody += `</div>`;

  return { title, body, htmlBody };
}