import type { InboxEmailItem } from './emailScanner';
import type { FlightStatus } from './flight';
import type { PendingScheduleAlert } from './scheduleChange';

/** Items waiting in the Inbox. */
export interface InboxCounts {
  emails: number;
  scheduleChanges: number; // Found by price checks
  total: number; // Inbox items: an email and a schedule change for the same flight count once
}

/** A tracked flight that an Inbox email may match. */
export interface InboxFlightSummary {
  id: number;
  airline: string;
  flightNumber: string | null;
  origin: string | null;
  destination: string | null;
  departureDate: string;
  pnr: string | null;
  operatingPnr?: string | null;
  status: FlightStatus;
  purchasePrice?: number | null;
  baselinePrice?: number;
  passengers?: number;
  currency?: string | null;
}

/** Everything the Inbox shows: emails, schedule changes, and the flights they may apply to. */
export interface InboxContents {
  emails: InboxEmailItem[];
  scheduleChanges: PendingScheduleAlert[];
  flights: InboxFlightSummary[];
  pointsCurrencies: string[];
  defaultCurrency: string;
  defaultPassengers: number;
  counts: InboxCounts;
}
