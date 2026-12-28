import type { HandledEmailSummary, HandledInboxItem, InboxEmailEventType } from '@/types';
import { flightLabel, resolvedAlertLabel, TimeFormat } from '../scheduleChanges/scheduleChangeLabels';

const EMAIL_NAMES: Record<InboxEmailEventType, string> = {
  new_booking: 'booking',
  rebook: 'rebooking',
  schedule_change: 'schedule change',
  cancellation: 'cancellation',
};

function emailFlightName(email: HandledEmailSummary): string {
  if (email.airline && email.flightNumber) return `${email.airline} ${email.flightNumber}`;
  if (email.origin && email.destination) return `${email.origin} → ${email.destination}`;
  return 'a flight';
}

/** One line saying what was done with a handled Inbox item. */
export function handledItemLabel(item: HandledInboxItem, timeFormat: TimeFormat): string {
  const { action, email, scheduleChange } = item;
  if (scheduleChange) {
    if (action === 'stopped_tracking') return `Stopped tracking ${flightLabel(scheduleChange.previous)}`;
    if (action === 'switched' || action === 'acknowledged' || action === 'dismissed') {
      return resolvedAlertLabel(scheduleChange, timeFormat);
    }
  }
  if (!email) return 'Handled an Inbox item';
  const flight = emailFlightName(email);
  if (action === 'flight_deleted' || (action === 'applied' && email.eventType === 'cancellation')) {
    return `Deleted ${flight}`;
  }
  if (action === 'flight_added') return `Added ${flight} from a booking email`;
  if (action === 'flight_updated' && email.eventType === 'new_booking') return `Marked ${flight} as booked`;
  if (action === 'flight_updated' || action === 'applied') {
    return `Applied the ${EMAIL_NAMES[email.eventType]} email for ${flight}`;
  }
  return `Denied the ${EMAIL_NAMES[email.eventType]} email for ${flight}`;
}

/** The trip and mailbox an item is about, when known. */
export function handledItemDetail(item: HandledInboxItem): string {
  const trip = item.email ?? item.scheduleChange?.previous ?? null;
  const date = item.email?.departureDate ?? item.scheduleChange?.previous.departureTime.slice(0, 10);
  return [
    trip?.origin && trip.destination ? `${trip.origin} → ${trip.destination}` : null,
    date,
    item.email ? item.email.accountLabel : 'From price check',
  ]
    .filter(Boolean)
    .join(' · ');
}
