import { EmailQueueItem } from '@/types';
import { formatCurrency } from '@/utils/format';
import { getAirlineName } from '@/utils/airline';
import { parseFlightLegs } from '@/utils/flightLegs';
import { escapeHtml, resolveBaseUrl } from './shared';

export interface EmailQueueAlertPayload {
  title: string;
  body: string;
  htmlBody: string;
}

const EVENT_TYPE_LABELS: Record<EmailQueueItem['eventType'], string> = {
  new_booking: 'New Flight Booking',
  rebook: 'Flight Rebook Detected',
  schedule_change: 'Flight Schedule Change',
  cancellation: 'Flight Cancellation Notice',
};

export function formatEmailQueueAlert(
  items: EmailQueueItem[],
  appBaseUrl?: string | null,
  defaultCurrency: string = 'USD'
): EmailQueueAlertPayload {
  const baseUrl = resolveBaseUrl(appBaseUrl);
  const queueReviewUrl = `${baseUrl}/dashboard/email-queue`;

  const isSingle = items.length === 1;
  const first = items[0];

  const title = isSingle
    ? `FlightSentry Email Detected: ${EVENT_TYPE_LABELS[first.eventType]} (${first.origin || '?'} → ${first.destination || '?'})`
    : `FlightSentry Email Scanner: ${items.length} New Flight Events Queued`;

  // Markdown Body (Discord, Slack, Generic Webhook)
  let body = isSingle
    ? `**${EVENT_TYPE_LABELS[first.eventType]} Detected**\n\n`
    : `**${items.length} New Airline Email Events Ready for Review**\n\n`;

  items.forEach((item, index) => {
    const carrierCode = (item.airline || '').toUpperCase();
    const carrierName = carrierCode ? getAirlineName(carrierCode) : 'Unknown Carrier';
    const outLegs = parseFlightLegs(item.legs);
    const retLegs = parseFlightLegs(item.returnLegs);
    const flightIdent =
      outLegs.length >= 2
        ? outLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → ')
        : carrierCode
        ? `${carrierCode}${item.flightNumber ? ` ${item.flightNumber}` : ''} (${carrierName})`
        : 'Flight Details Pending';
    const routeStr =
      outLegs.length >= 2
        ? [outLegs[0].origin, ...outLegs.map((l) => l.destination)].join(' → ')
        : `${item.origin || '???'} → ${item.destination || '???'}`;
    const itemUrl = `${baseUrl}/dashboard/email-queue?itemId=${item.id}`;

    if (!isSingle) {
      body += `**${index + 1}. ${EVENT_TYPE_LABELS[item.eventType]}** — Inbox: \`${item.accountLabel}\`\n`;
    } else {
      body += `**Source Inbox:** \`${item.accountLabel}\`\n`;
    }

    const isRoundTripItem = item.tripType === 'round_trip' && Boolean(item.returnDate);
    if (isRoundTripItem) {
      const retIdent =
        retLegs.length >= 2
          ? ` · ${retLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → ')}`
          : item.returnAirline && item.returnFlightNumber
          ? ` · ${item.returnAirline} ${item.returnFlightNumber}`
          : '';
      body += `• **Route:** ${item.origin || '???'} ⇄ ${item.destination || '???'} (Round-Trip)\n`;
      body += `• **OUT:** ${item.departureDate || 'TBD'} · ${flightIdent}${outLegs.length >= 2 ? ` (${routeStr})` : ''}\n`;
      body += `• **RET:** ${item.returnDate}${retIdent}\n`;
    } else {
      body += `• **Route:** ${routeStr} · **Date:** ${item.departureDate || 'TBD'}\n`;
      body += `• **Flight:** ${flightIdent}\n`;
    }
    if (item.pnr) {
      const partnerPnrSuffix =
        item.operatingPnr && item.operatingPnr.trim().toUpperCase() !== item.pnr.trim().toUpperCase()
          ? ` (Partner: ${item.operatingPnr})`
          : '';
      body += `• **PNR:** ${item.pnr}${partnerPnrSuffix}\n`;
    }
    if (item.price && item.price > 0) {
      if (item.isPoints === 1) {
        const programLabel = item.currency && item.currency !== 'PTS' ? ` (${item.currency})` : '';
        const taxesSuffix =
          item.taxesAmount && item.taxesAmount > 0
            ? ` + ${formatCurrency(item.taxesAmount, item.taxesCurrency || defaultCurrency)} taxes`
            : '';
        body += `• **Points Redeemed:** ${formatCurrency(item.price, item.currency || 'PTS')}${programLabel}${taxesSuffix}\n`;
      } else {
        const extrasSuffix =
          item.nonFareExtrasAmount && item.nonFareExtrasAmount > 0 && item.nonFareExtrasAmount < item.price
            ? ` (incl. ${formatCurrency(item.nonFareExtrasAmount, item.currency || defaultCurrency)} extras → ${formatCurrency(item.price - item.nonFareExtrasAmount, item.currency || defaultCurrency)} base)`
            : '';
        body += `• **Paid Fare:** ${formatCurrency(item.price, item.currency || defaultCurrency)}${extrasSuffix}\n`;
      }
    }
    if (item.emailSubject) {
      body += `• **Subject:** ${item.emailSubject}\n`;
    }
    body += `• 👉 [Review, Edit, or Deny Item](${itemUrl})\n\n`;
  });

  body += `📥 [Open Full Email Review Queue](${queueReviewUrl})`;

  // HTML Body (SMTP Email)
  let htmlBody = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">`;
  htmlBody += `<h2 style="color: #0f172a; margin-bottom: 6px;">${
    isSingle
      ? `${escapeHtml(EVENT_TYPE_LABELS[first.eventType])} Detected`
      : `${items.length} New Airline Email Events Queued`
  }</h2>`;
  htmlBody += `<p style="font-size: 14px; color: #475569; margin-top: 0;">FlightSentry staged incoming airline email events for your review before modifying tracked flights.</p>`;

  items.forEach((item) => {
    const carrierCode = (item.airline || '').toUpperCase();
    const carrierName = carrierCode ? getAirlineName(carrierCode) : 'Unknown Carrier';
    const outLegs = parseFlightLegs(item.legs);
    const retLegs = parseFlightLegs(item.returnLegs);
    const outFlightHtml =
      outLegs.length >= 2
        ? escapeHtml(outLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → '))
        : escapeHtml(
            carrierCode ? `${carrierCode} ${item.flightNumber || ''} (${carrierName})` : 'Pending'
          );
    const outRouteHtml =
      outLegs.length >= 2
        ? escapeHtml([outLegs[0].origin, ...outLegs.map((l) => l.destination)].join(' → '))
        : `${escapeHtml(item.origin || '???')} &rarr; ${escapeHtml(item.destination || '???')}`;
    const itemUrl = `${baseUrl}/dashboard/email-queue?itemId=${item.id}`;

    htmlBody += `<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 14px;">`;
    htmlBody += `<p style="margin: 0 0 6px 0; font-size: 13px; color: #0284c7; font-weight: 700;">${escapeHtml(
      EVENT_TYPE_LABELS[item.eventType]
    )} &middot; Inbox: ${escapeHtml(item.accountLabel)}</p>`;
    const isRoundTripItem = item.tripType === 'round_trip' && Boolean(item.returnDate);
    if (isRoundTripItem) {
      const retIdent =
        retLegs.length >= 2
          ? ` &middot; ${escapeHtml(retLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → '))}`
          : item.returnAirline && item.returnFlightNumber
          ? ` &middot; ${escapeHtml(item.returnAirline)} ${escapeHtml(item.returnFlightNumber)}`
          : '';
      htmlBody += `<p style="margin: 4px 0; font-size: 15px;"><strong>${escapeHtml(
        item.origin || '???'
      )} &harr; ${escapeHtml(item.destination || '???')}</strong> (Round-Trip)</p>`;
      htmlBody += `<p style="margin: 4px 0; font-size: 13px;"><strong>OUT:</strong> ${escapeHtml(
        item.departureDate || 'Date TBD'
      )} &middot; ${outFlightHtml}</p>`;
      htmlBody += `<p style="margin: 4px 0; font-size: 13px;"><strong>RET:</strong> ${escapeHtml(
        item.returnDate || ''
      )}${retIdent}</p>`;
    } else {
      htmlBody += `<p style="margin: 4px 0; font-size: 15px;"><strong>${outRouteHtml}</strong> &middot; ${escapeHtml(
        item.departureDate || 'Date TBD'
      )}</p>`;
      htmlBody += `<p style="margin: 4px 0; font-size: 13px;"><strong>Flight:</strong> ${outFlightHtml}</p>`;
    }
    if (item.pnr) {
      const partnerSuffix =
        item.operatingPnr && item.operatingPnr.trim().toUpperCase() !== item.pnr.trim().toUpperCase()
          ? ` (Partner: ${escapeHtml(item.operatingPnr)})`
          : '';
      htmlBody += `<p style="margin: 4px 0; font-size: 13px;"><strong>PNR:</strong> ${escapeHtml(item.pnr)}${partnerSuffix}</p>`;
    }
    if (item.price && item.price > 0) {
      if (item.isPoints === 1) {
        const programLabel = item.currency && item.currency !== 'PTS' ? ` (${escapeHtml(item.currency)})` : '';
        const taxesSuffix =
          item.taxesAmount && item.taxesAmount > 0
            ? ` + ${escapeHtml(formatCurrency(item.taxesAmount, item.taxesCurrency || defaultCurrency))} taxes`
            : '';
        htmlBody += `<p style="margin: 4px 0; font-size: 13px;"><strong>Points Redeemed:</strong> ${escapeHtml(
          formatCurrency(item.price, item.currency || 'PTS')
        )}${programLabel}${taxesSuffix}</p>`;
      } else {
        const htmlExtrasSuffix =
          item.nonFareExtrasAmount && item.nonFareExtrasAmount > 0 && item.nonFareExtrasAmount < item.price
            ? ` (incl. ${formatCurrency(item.nonFareExtrasAmount, item.currency || defaultCurrency)} extras → ${formatCurrency(item.price - item.nonFareExtrasAmount, item.currency || defaultCurrency)} base)`
            : '';
        htmlBody += `<p style="margin: 4px 0; font-size: 13px;"><strong>Paid Fare:</strong> ${escapeHtml(
          `${formatCurrency(item.price, item.currency || defaultCurrency)}${htmlExtrasSuffix}`
        )}</p>`;
      }
    }
    if (item.emailSubject) {
      htmlBody += `<p style="margin: 4px 0; font-size: 12px; color: #64748b;">Subject: ${escapeHtml(
        item.emailSubject
      )}</p>`;
    }
    htmlBody += `<p style="margin: 10px 0 0 0;"><a href="${escapeHtml(
      itemUrl
    )}" style="color: #0284c7; font-weight: 600; font-size: 13px; text-decoration: none;">Review, Edit, or Deny Item &rarr;</a></p>`;
    htmlBody += `</div>`;
  });

  htmlBody += `<p style="margin-top: 20px;"><a href="${escapeHtml(
    queueReviewUrl
  )}" style="background-color: #0f172a; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">Open Email Review Queue</a></p>`;
  htmlBody += `</div>`;

  return { title, body, htmlBody };
}