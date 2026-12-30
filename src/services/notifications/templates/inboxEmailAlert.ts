import { InboxEmailItem } from '@/types';
import { formatCurrency } from '@/utils/format';
import { getAirlineName } from '@/utils/airline';
import { formatTripRoute } from '@/utils/returnAirports';
import { parseFlightLegs } from '@/utils/flightLegs';
import { AlertPayload, AlertRow, AlertSection, renderAlert } from './alertLayout';
import { formatAlertDate, MISSING_APP_URL_NOTE, resolveBaseUrl } from './shared';

const EVENT_TYPE_LABELS: Record<InboxEmailItem['eventType'], string> = {
  new_booking: 'New Booking',
  rebook: 'Rebooked Flight',
  schedule_change: 'Schedule Change',
  cancellation: 'Cancellation',
};

const NEXT_STEPS: Record<InboxEmailItem['eventType'], string> = {
  new_booking: 'Go to your Inbox to add this booking.',
  rebook: 'Go to your Inbox to update your flight.',
  schedule_change: 'Go to your Inbox to apply the new flight details.',
  cancellation: 'Go to your Inbox to remove the cancelled flight.',
};

/** Items listed in one alert. The rest are counted, so a large scan stays readable. */
const MAX_LISTED_ITEMS = 10;

function routeLabel(item: InboxEmailItem): string {
  const legs = parseFlightLegs(item.legs);
  if (item.tripType === 'round_trip' && item.returnDate) {
    return formatTripRoute(item, '???');
  }
  return legs.length >= 2
    ? [legs[0].origin, ...legs.map((l) => l.destination)].join(' → ')
    : `${item.origin || '???'} → ${item.destination || '???'}`;
}

function dateLabel(item: InboxEmailItem): string {
  const departure = item.departureDate ? formatAlertDate(item.departureDate) : 'Date not found in the email';
  return item.tripType === 'round_trip' && item.returnDate
    ? `${departure} – ${formatAlertDate(item.returnDate)}`
    : departure;
}

function flightLabel(legsJson: string | null | undefined, airline?: string | null, number?: string | null): string {
  const legs = parseFlightLegs(legsJson);
  if (legs.length >= 2) return legs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → ');
  const code = (airline || '').toUpperCase();
  return code ? `${code}${number ? ` ${number}` : ''} (${getAirlineName(code)})` : '';
}

function priceRow(item: InboxEmailItem, defaultCurrency: string): AlertRow | null {
  if (!item.price || item.price <= 0) return null;
  if (item.isPoints === 1) {
    const program = item.currency && item.currency !== 'PTS' ? ` (${item.currency})` : '';
    const taxes =
      item.taxesAmount && item.taxesAmount > 0
        ? ` + ${formatCurrency(item.taxesAmount, item.taxesCurrency || defaultCurrency)} taxes`
        : '';
    return { label: 'Points used', value: `${formatCurrency(item.price, item.currency || 'PTS')}${program}${taxes}` };
  }
  const currency = item.currency || defaultCurrency;
  const extras = item.nonFareExtrasAmount;
  const extrasLabel =
    extras && extras > 0 && extras < item.price
      ? `, including ${formatCurrency(extras, currency)} of extras`
      : '';
  return { label: 'Paid', value: `${formatCurrency(item.price, currency)}${extrasLabel}` };
}

function itemRows(item: InboxEmailItem, defaultCurrency: string): AlertRow[] {
  const rows: AlertRow[] = [];
  const outFlight = flightLabel(item.legs, item.airline, item.flightNumber);

  if (item.tripType === 'round_trip' && item.returnDate) {
    const returnFlight = flightLabel(item.returnLegs, item.returnAirline, item.returnFlightNumber);
    if (outFlight) rows.push({ label: 'Outbound', value: outFlight });
    if (returnFlight) rows.push({ label: 'Return', value: returnFlight });
  } else {
    rows.push({ label: 'Flight', value: outFlight || 'Not found in the email' });
  }
  if (item.pnr) {
    const partner =
      item.operatingPnr && item.operatingPnr.trim().toUpperCase() !== item.pnr.trim().toUpperCase()
        ? ` (Partner: ${item.operatingPnr})`
        : '';
    rows.push({ label: 'Confirmation', value: `${item.pnr}${partner}` });
  }
  const price = priceRow(item, defaultCurrency);
  if (price) rows.push(price);
  if (item.emailSubject) rows.push({ label: 'Email subject', value: item.emailSubject });
  rows.push({ label: 'Mailbox', value: item.accountLabel });
  return rows;
}

export function formatInboxEmailAlert(
  items: InboxEmailItem[],
  appBaseUrl?: string | null,
  defaultCurrency: string = 'USD'
): AlertPayload {
  const baseUrl = resolveBaseUrl(appBaseUrl);
  const inboxUrl = `${baseUrl}/dashboard/inbox`;
  const first = items[0];
  const isSingle = items.length === 1;
  const hiddenCount = Math.max(0, items.length - MAX_LISTED_ITEMS);

  const sections: AlertSection[] = items.slice(0, MAX_LISTED_ITEMS).map((item) => ({
    title: isSingle ? undefined : `${EVENT_TYPE_LABELS[item.eventType]}: ${routeLabel(item)}`,
    subtitle: isSingle ? undefined : dateLabel(item),
    rows: itemRows(item, defaultCurrency),
    link: !isSingle && baseUrl ? { label: 'Review', url: `${inboxUrl}?itemId=${item.id}` } : undefined,
  }));

  return renderAlert({
    subject: isSingle
      ? `${EVENT_TYPE_LABELS[first.eventType]} to Review: ${routeLabel(first)}`
      : `${items.length} Airline Emails to Review`,
    tone: isSingle && first.eventType === 'cancellation' ? 'warning' : 'info',
    label: isSingle ? EVENT_TYPE_LABELS[first.eventType] : 'Inbox',
    heading: isSingle ? routeLabel(first) : `${items.length} airline emails to review`,
    subheading: isSingle ? dateLabel(first) : undefined,
    intro: isSingle ? NEXT_STEPS[first.eventType] : 'Go to your Inbox to review and apply them.',
    sections,
    note: hiddenCount > 0 ? `${hiddenCount} more ${hiddenCount === 1 ? 'is' : 'are'} waiting in the Inbox.` : undefined,
    actions: baseUrl
      ? [
          {
            label: isSingle ? 'Review in Inbox' : 'Open Inbox',
            url: isSingle ? `${inboxUrl}?itemId=${first.id}` : inboxUrl,
            primary: true,
          },
        ]
      : [],
    footer: baseUrl ? undefined : MISSING_APP_URL_NOTE,
  });
}
