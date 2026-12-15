import { Flight, RouteItinerary } from '@/types';
import { formatCurrency, formatPercent } from '@/utils/format';
import { getAirlineName, getGoogleFlightsUrl } from '@/utils/airline';
import { formatFlexDateSpan, formatShortFlexDate, normalizeDepartureFlexDays, resolveWinningFlexDate } from '@/utils/flexDates';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { escapeHtml, resolveBaseUrl, extractCompetitorSummaries, renderCompetitorsMarkdown, renderCompetitorsHtml } from './shared';

export interface PriceDropAlertPayload {
  title: string;
  body: string;
  htmlBody: string;
}

export function formatPriceDropAlert(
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
): PriceDropAlertPayload {
  const isPurchased = flight.purchasePrice !== null && flight.purchasePrice !== undefined && flight.purchasePrice > 0;
  const purchaseBreakdown = resolveFlightPurchaseBreakdown(flight);
  const benchmarkPrice = isPurchased ? flight.purchasePrice! : flight.baselinePrice;
  const benchmarkLabel = isPurchased
    ? purchaseBreakdown.hasExtras
      ? 'Tracked Base Fare'
      : 'Purchase Price'
    : 'Initial Baseline';
  const alertType = isPurchased ? 'Rebooking Savings Drop Alert' : 'Price Drop Alert';
  const savingsAmount = benchmarkPrice - newPrice;
  const savingsPercent = benchmarkPrice > 0 ? (savingsAmount / benchmarkPrice) * 100 : 0;
  const paxCount = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const carryOnCount = flight.carryOnBags ?? 0;
  const checkedCount = flight.checkedBags ?? 0;
  const travelerParts: string[] = [];
  if (paxCount > 1) travelerParts.push(`${paxCount} Adults`);
  if (carryOnCount > 0) travelerParts.push(`${carryOnCount} Carry-On`);
  if (checkedCount > 0) travelerParts.push(`${checkedCount} Checked`);
  const travelerSummary = travelerParts.join(' · ');

  // Resolve leading carrier and flight identification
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
  const title = `${alertType}: ${flight.origin} ${routeArrow} ${flight.destination} via ${leadingAirlineCode}${leadingFlightNum ? ` #${leadingFlightNum}` : ''} (${formatCurrency(newPrice, currency)})`;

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
    : 'Competing Airline Fares (Same Query)';

  // Markdown Body (Discord, Slack, Generic Webhook)
  let body = `**${alertType}!**\n\n`;
  body += `**Route:** ${flight.origin} ${routeArrow} ${flight.destination}${isRoundTrip ? ' (Round-Trip)' : ''}\n`;
  if (isRoundTrip) {
    const retIdent =
      flight.returnAirline && flight.returnFlightNumber
        ? ` · ${flight.returnAirline} ${flight.returnFlightNumber}`
        : '';
    body += `**OUT:** ${flight.departureDate} · ${flightIdentifier} (${leadingAirlineName})\n`;
    body += `**RET:** ${flight.returnDate}${retIdent}\n`;
  } else {
    body += `**${isFlightNumMode ? 'Tracked Flight' : 'Leading Flight'}:** ${flightIdentifier} (${leadingAirlineName})\n`;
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
  if (flight.pnr) body += `**Booking Confirmation (PNR):** ${flight.pnr}\n`;
  if (details?.sourceUsed) body += `**Data Provider:** ${details.sourceUsed}\n`;
  body += `\n`;
  body += `**${benchmarkLabel}:** ${formatCurrency(benchmarkPrice, currency)}${paxCount > 1 ? '/person' : ''}\n`;
  if (isPurchased && purchaseBreakdown.hasExtras) {
    body +=
      paxCount > 1
        ? `**Receipt Paid:** ${formatCurrency(purchaseBreakdown.groupTotalPaid, currency)} total (incl. ${formatCurrency(purchaseBreakdown.groupExtras, currency)} non-fare extras)\n`
        : `**Receipt Paid:** ${formatCurrency(purchaseBreakdown.perPersonTotalPaid, currency)} (incl. ${formatCurrency(purchaseBreakdown.perPersonExtras, currency)} non-fare extras)\n`;
  }
  body += `**New Lowest Fare:** ${formatCurrency(newPrice, currency)}${paxCount > 1 ? `/person (${formatCurrency(newPrice * paxCount, currency)} total for ${paxCount} adults)` : ''}\n`;
  body += `**Total Savings:** ${formatCurrency(savingsAmount * paxCount, currency)} (${formatPercent(savingsPercent)})\n\n`;

  if (includeAlternatives && alternativeFlights.length > 0) {
    body += renderCompetitorsMarkdown(alternativeFlights, currency, alternativesHeading, {
      airlineCode: leadingAirlineCode,
      price: newPrice,
    });
  }

  body += `📊 [View Price History in FlightSentry](${flightHistoryUrl}) · 🔗 [Verify & Book on Google Flights](${googleFlightsUrl})`;

  // HTML Body (SMTP Email)
  let htmlBody = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">`;
  htmlBody += `<h2 style="color: #0f172a; margin-bottom: 4px;">${escapeHtml(alertType)}!</h2>`;
  htmlBody += `<p style="font-size: 16px; margin-top: 0; color: #475569;"><strong>${escapeHtml(flight.origin || '')} ${isRoundTrip ? '&harr;' : '&rarr;'} ${escapeHtml(flight.destination || '')}</strong>${isRoundTrip ? ' (Round-Trip)' : ''}</p>`;
  htmlBody += `<div style="background-color: #f1f5f9; padding: 14px 18px; border-radius: 8px; margin-bottom: 20px;">`;
  if (isRoundTrip) {
    const retIdent =
      flight.returnAirline && flight.returnFlightNumber
        ? ` &middot; ${escapeHtml(flight.returnAirline)} ${escapeHtml(flight.returnFlightNumber)}`
        : '';
    htmlBody += `<p style="margin: 4px 0;"><strong>OUT:</strong> ${escapeHtml(flight.departureDate)} &middot; ${escapeHtml(flightIdentifier)} (${escapeHtml(leadingAirlineName)})</p>`;
    htmlBody += `<p style="margin: 4px 0;"><strong>RET:</strong> ${escapeHtml(flight.returnDate || '')}${retIdent}</p>`;
  } else {
    htmlBody += `<p style="margin: 4px 0;"><strong>${isFlightNumMode ? 'Tracked Flight' : 'Winning Flight'}:</strong> ${escapeHtml(flightIdentifier)} (${escapeHtml(leadingAirlineName)})</p>`;
    if (flexDays > 0) {
      htmlBody += `<p style="margin: 4px 0;"><strong>Monitored Window:</strong> ${escapeHtml(formatFlexDateSpan(flight.departureDate, flexDays, { direction: flight.departureFlexDirection }))}</p>`;
      if (winningFlex) {
        htmlBody += `<p style="margin: 4px 0; color: #16a34a;"><strong>Best Departure Date:</strong> ${escapeHtml(formatShortFlexDate(winningFlex.date, { includeWeekday: true }))} (${escapeHtml(winningFlex.date)})</p>`;
      }
    } else {
      htmlBody += `<p style="margin: 4px 0;"><strong>Departure Date:</strong> ${escapeHtml(flight.departureDate)}</p>`;
    }
  }
  htmlBody += `<p style="margin: 4px 0;"><strong>Cabin Class:</strong> ${escapeHtml(flight.cabinClass.replace('_', ' '))} &middot; <strong>Tier:</strong> ${escapeHtml(flight.fareTier)}</p>`;
  if (travelerSummary) htmlBody += `<p style="margin: 4px 0;"><strong>Travelers &amp; Bags:</strong> ${escapeHtml(travelerSummary)}</p>`;
  if (flight.pnr) htmlBody += `<p style="margin: 4px 0;"><strong>PNR:</strong> ${escapeHtml(flight.pnr)}</p>`;
  if (details?.sourceUsed) htmlBody += `<p style="margin: 4px 0; font-size: 12px; color: #64748b;">Verified via ${escapeHtml(details.sourceUsed)}</p>`;
  htmlBody += `</div>`;
  htmlBody += `<div style="border-top: 2px solid #e2e8f0; border-bottom: 2px solid #e2e8f0; padding: 14px 0; margin-bottom: 20px;">`;
  htmlBody += `<table style="width: 100%; border-collapse: collapse;">`;
  htmlBody += `<tr><td style="color: #64748b; padding: 4px 0;">${escapeHtml(benchmarkLabel)}:</td><td style="text-align: right; font-weight: 600;">${escapeHtml(formatCurrency(benchmarkPrice, currency))}${paxCount > 1 ? '/person' : ''}${
    isPurchased && purchaseBreakdown.hasExtras
      ? `<span style="display:block;font-size:11px;font-weight:500;color:#64748b;">Receipt: ${escapeHtml(
          formatCurrency(
            paxCount > 1 ? purchaseBreakdown.groupTotalPaid : purchaseBreakdown.perPersonTotalPaid,
            currency
          )
        )}${paxCount > 1 ? ' total' : ''} (incl. ${escapeHtml(
          formatCurrency(
            paxCount > 1 ? purchaseBreakdown.groupExtras : purchaseBreakdown.perPersonExtras,
            currency
          )
        )} extras)</span>`
      : ''
  }</td></tr>`;
  htmlBody += `<tr><td style="color: #0f172a; font-size: 18px; font-weight: bold; padding: 4px 0;">New Lowest Price:</td><td style="text-align: right; font-size: 20px; font-weight: 800; color: #16a34a;">${escapeHtml(formatCurrency(newPrice, currency))}${paxCount > 1 ? `<span style="display:block;font-size:12px;font-weight:500;color:#64748b;">${escapeHtml(formatCurrency(newPrice * paxCount, currency))} total (${paxCount} adults)</span>` : ''}</td></tr>`;
  htmlBody += `<tr><td style="color: #16a34a; font-weight: 600; padding: 4px 0;">Total Savings:</td><td style="text-align: right; font-weight: 700; color: #16a34a;">${escapeHtml(formatCurrency(savingsAmount * paxCount, currency))} (${escapeHtml(formatPercent(savingsPercent))})</td></tr>`;
  htmlBody += `</table>`;
  htmlBody += `</div>`;

  if (includeAlternatives && alternativeFlights.length > 0) {
    htmlBody += renderCompetitorsHtml(alternativeFlights, currency, alternativesHeading, {
      airlineCode: leadingAirlineCode,
      price: newPrice,
    });
  }

  htmlBody += `<p style="margin-top: 24px;"><a href="${escapeHtml(flightHistoryUrl)}" style="background-color: #0284c7; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block; margin-right: 10px;">View Price History</a><a href="${escapeHtml(googleFlightsUrl)}" style="background-color: #0f172a; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">Verify &amp; Book on Google Flights</a></p>`;
  htmlBody += `</div>`;

  return { title, body, htmlBody };
}