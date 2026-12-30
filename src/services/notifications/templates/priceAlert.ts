import { Flight, RouteItinerary, ScraperEngine } from '@/types';
import { formatProviderLabel } from '@/services/searchTelemetry';
import { formatCurrency, formatPercent } from '@/utils/format';
import { formatTripRoute } from '@/utils/returnAirports';
import { getAirlineName, getGoogleFlightsUrl } from '@/utils/airline';
import { formatFlexDateSpan, normalizeDepartureFlexDays, resolveWinningFlexDate } from '@/utils/flexDates';
import { getKayakFlightsUrl } from '@/utils/kayakUrl';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { formatScraperEngineLabel } from '@/utils/scraperEngine';
import { cleanDisplayTime } from '@/utils/scheduleTime';
import { AlertListItem, AlertPayload, AlertRow, renderAlert } from './alertLayout';
import { extractCompetitorSummaries, formatAlertDate, MISSING_APP_URL_NOTE, resolveBaseUrl } from './shared';

export interface PriceAlertDetails {
  airline?: string | null;
  flightNumber?: string | null;
  metadata?: string | null;
  sourceUsed?: string | null;
  scraperEngine?: ScraperEngine | null;
  itineraries?: RouteItinerary[];
}

/** Whether the alerted fare itself came from KAYAK, and not only another fare in the same check. */
function isKayakFare(details: PriceAlertDetails | undefined, airline: string, price: number): boolean {
  if (details?.sourceUsed !== 'openfarescraper') return false;
  if (details.scraperEngine === 'kayak') return true;
  const itinerary = details.itineraries?.find(
    (it) =>
      it.price === price &&
      (it.airline || '').toUpperCase() === airline &&
      (!details.flightNumber || it.flightNumber === details.flightNumber)
  );
  return itinerary?.provider === 'kayak';
}

export function buildPriceAlert(
  direction: 'drop' | 'increase',
  flight: Flight,
  newPrice: number,
  details: PriceAlertDetails | undefined,
  currency: string,
  appBaseUrl?: string | null
): AlertPayload {
  const isDrop = direction === 'drop';
  const isBooked = isDrop && Boolean(flight.purchasePrice && flight.purchasePrice > 0);
  const benchmark = isBooked ? flight.purchasePrice! : flight.baselinePrice;
  const change = Math.abs(newPrice - benchmark);
  const changePercent = benchmark > 0 ? (change / benchmark) * 100 : 0;
  const pax = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const money = (amount: number) => formatCurrency(amount, currency);
  const perPerson = pax > 1 ? ' per person' : '';

  const airline = (details?.airline || flight.airline || '').toUpperCase();
  const airlineName = getAirlineName(airline);
  const flightNumber = details?.flightNumber || flight.flightNumber || '';
  const flightName = airline && flightNumber ? `${airline} ${flightNumber}` : airlineName || airline;
  const flightLabel =
    flightName && airlineName && flightName !== airlineName ? `${flightName} (${airlineName})` : flightName;

  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const isSpecificFlight = flight.searchMode === 'FlightNumber' && Boolean(flight.flightNumber);
  const route = formatTripRoute({ ...flight, tripType: isRoundTrip ? 'round_trip' : 'one_way' });

  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });
  const winningDate =
    flexDays > 0
      ? resolveWinningFlexDate({
          ...flight,
          latestMetadata: details?.itineraries
            ? JSON.stringify(details.itineraries)
            : details?.metadata ?? flight.latestMetadata,
        })?.date
      : undefined;

  // Trip details
  const datesWatched = formatFlexDateSpan(flight.departureDate, flexDays, {
    direction: flight.departureFlexDirection,
  });
  const rows: AlertRow[] = [];
  let dates: string;
  if (isRoundTrip) {
    dates = `${formatAlertDate(flight.departureDate)} – ${formatAlertDate(flight.returnDate!)}`;
    if (flightLabel) rows.push({ label: 'Outbound', value: flightLabel });
    if (flight.returnAirline && flight.returnFlightNumber) {
      rows.push({ label: 'Return', value: `${flight.returnAirline} ${flight.returnFlightNumber}` });
    }
  } else {
    if (flightLabel) rows.push({ label: isSpecificFlight ? 'Flight' : 'Cheapest flight', value: flightLabel });
    if (winningDate) {
      dates = `${formatAlertDate(winningDate)} (cheapest date)`;
      rows.push({ label: 'Dates watched', value: datesWatched });
    } else {
      dates = flexDays > 0 ? datesWatched : formatAlertDate(flight.departureDate);
    }
  }
  const cabin = flight.cabinClass.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  rows.push({ label: 'Cabin and fare', value: `${cabin} · ${flight.fareTier}` });

  const travelers: string[] = [];
  if (pax > 1) travelers.push(`${pax} adults`);
  if (flight.carryOnBags) travelers.push(`${flight.carryOnBags} carry-on`);
  if (flight.checkedBags) travelers.push(`${flight.checkedBags} checked`);
  if (travelers.length > 0) rows.push({ label: 'Travelers and bags', value: travelers.join(' · ') });
  if (flight.pnr) rows.push({ label: 'Confirmation', value: flight.pnr });
  if (details?.sourceUsed) {
    const engine =
      details.sourceUsed === 'openfarescraper' ? formatScraperEngineLabel(details.scraperEngine) : '';
    rows.push({ label: 'Found by', value: `${formatProviderLabel(details.sourceUsed)}${engine ? ` (${engine})` : ''}` });
  }

  // Price comparison
  const priceRows: AlertRow[] = [
    { label: isBooked ? 'Fare you paid' : 'Starting price', value: `${money(benchmark)}${perPerson}` },
  ];
  if (isBooked) {
    const paid = resolveFlightPurchaseBreakdown(flight);
    if (paid.hasExtras) {
      const [total, extras] =
        pax > 1 ? [paid.groupTotalPaid, paid.groupExtras] : [paid.perPersonTotalPaid, paid.perPersonExtras];
      priceRows.push({ label: 'Receipt total', value: `${money(total)}, including ${money(extras)} of extras` });
    }
  }
  priceRows.push({
    label: isBooked ? 'You could save' : isDrop ? 'Down' : 'Up',
    value: `${money(change * pax)}${pax > 1 ? ' in total' : ''} (${formatPercent(changePercent)})`,
  });

  // Other fares from the same check
  const fares = extractCompetitorSummaries(details?.itineraries, details?.metadata, flight.ignoredItineraries);
  const showFares = isSpecificFlight ? flight.monitorRouteAlternatives === 1 : fares.length > 1;
  const items: AlertListItem[] = (showFares ? fares : [])
    .filter((f) => !isSpecificFlight || !(f.code === airline && f.flightNumber === flightNumber))
    .map((f) => {
      const parts: string[] = [];
      if (f.flightNumber) parts.push(`${f.code} ${f.flightNumber}`);
      if (f.isNonstop !== undefined) {
        const stops = f.stops || 1;
        parts.push(f.isNonstop ? 'Nonstop' : `${stops} ${stops === 1 ? 'stop' : 'stops'}`);
      }
      const time = cleanDisplayTime(f.departureTime);
      if (time) parts.push(time);
      return {
        name: f.name,
        detail: parts.join(' · '),
        value: money(f.price),
        highlight: !isSpecificFlight && f.code === airline && f.price === newPrice,
      };
    });

  // Links
  const linkFlight = winningDate ? { ...flight, departureDate: winningDate } : flight;
  const baseUrl = resolveBaseUrl(appBaseUrl);
  const actions: { label: string; url: string; primary?: boolean }[] = [];
  if (baseUrl) {
    actions.push({ label: 'View Price History', url: `${baseUrl}/dashboard/flights/${flight.id}`, primary: true });
  }
  actions.push({ label: 'Google Flights', url: getGoogleFlightsUrl(linkFlight, currency) });
  if (isKayakFare(details, airline, newPrice)) {
    actions.push({ label: 'KAYAK', url: getKayakFlightsUrl(linkFlight, currency) });
  }

  const label = isBooked ? 'Rebook and Save' : isDrop ? 'Price Drop' : 'Price Increase';
  return renderAlert({
    subject: `${label}: ${route} is now ${money(newPrice)}${flightName ? ` (${flightName})` : ''}`,
    tone: isDrop ? 'positive' : 'negative',
    label,
    heading: `${route}${isRoundTrip ? ' (round trip)' : ''}`,
    subheading: dates,
    intro: isBooked
      ? 'The fare is now lower than what you paid. Check the change rules on your ticket before rebooking.'
      : undefined,
    hero: {
      label: isDrop ? 'Lowest fare now' : 'Fare now',
      value: money(newPrice),
      detail: pax > 1 ? `per person, ${money(newPrice * pax)} for ${pax} adults` : undefined,
      rows: priceRows,
    },
    sections: [{ rows }],
    list: items.length > 0 ? { title: isSpecificFlight ? 'Other flights on this route' : 'Fares by airline', items } : undefined,
    actions,
    footer: baseUrl ? undefined : MISSING_APP_URL_NOTE,
  });
}
