import type { InboxEmailEventType } from './emailScanner';
import type { ScheduleAlert, ScheduleEntry } from './scheduleChange';

/** What was done with an Inbox item. `superseded`: closed by the Email Scanner, not by the user. */
export type InboxActionType =
  | 'flight_added'
  | 'flight_updated'
  | 'flight_deleted'
  | 'denied'
  | 'switched'
  | 'acknowledged'
  | 'dismissed'
  | 'stopped_tracking'
  | 'superseded';

export interface ValueChange {
  before: string | number | null;
  after: string | number | null;
}

/** What an action changed, as needed to undo it. */
export interface InboxActionDetails {
  emails: Array<{ id: number; edited: Record<string, ValueChange> }>; // Closed emails, with edits made while applying
  scheduleChanges: Array<{ id: number; suggestion: ScheduleEntry | null }>; // Closed schedule changes, as first suggested
  flightChanges: Record<string, ValueChange>;
  historyIds: number[]; // Price history entries the action added
}

export interface InboxAction {
  id: number;
  action: InboxActionType;
  flightId: number | null;
  emailId: number | null;
  scheduleChangeId: number | null;
  details: InboxActionDetails;
  handledAt: string;
}

export interface HandledEmailSummary {
  id: number;
  eventType: InboxEmailEventType;
  emailSubject: string | null;
  accountLabel: string;
  airline: string | null;
  flightNumber: string | null;
  origin: string | null;
  destination: string | null;
  departureDate: string | null;
}

/** One handled item in Inbox History. */
export interface HandledInboxItem {
  key: string; // Names the item in the undo route: action-1, email-2 or alert-3
  action: InboxActionType | 'applied'; // `applied`: before v1.1.16, or its flight was deleted since
  email: HandledEmailSummary | null;
  scheduleChange: ScheduleAlert | null;
  flightId: number | null;
  handledAt: string;
  undoBlockedReason: string | null; // Null when the item can be undone
  undoDeletesFlight: boolean; // The email added the flight, so undoing deletes it
}
