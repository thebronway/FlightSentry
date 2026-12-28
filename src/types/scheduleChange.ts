import type { FlightStatus, SearchMode } from './flight';

/** One single-flight-number itinerary from a full flight list, as kept for schedule comparison. */
export interface ScheduleEntry {
  airline: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string; // YYYY-MM-DD HH:MM, local to the departure airport
  arrivalTime: string | null;
  stops: number;
  price: number | null;
}

/** The last full flight list in which each watched flight was found. */
export interface ScheduleBaseline {
  flightId: number;
  watchKey: string; // Changes when the tracked flight or date changes, discarding the baseline
  entries: ScheduleEntry[];
  missCount: number; // Full-list checks in a row without the tracked flight
  capturedAt: string;
  updatedAt: string;
}

export type ScheduleAlertKind = 'renumbered' | 'retimed' | 'not_listed' | 'ignore_moved';
/** `email_applied`: closed by applying the airline's email for the same flight from the Inbox. */
export type ScheduleAlertState = 'pending' | 'accepted' | 'dismissed' | 'applied' | 'cleared' | 'email_applied';

export interface ScheduleAlert {
  id: number;
  flightId: number;
  kind: ScheduleAlertKind;
  previous: ScheduleEntry;
  suggestion: ScheduleEntry | null;
  options: ScheduleEntry[];
  missCount: number;
  state: ScheduleAlertState;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface ScheduleAlertFlightSummary {
  id: number;
  searchMode: SearchMode;
  airline: string | null;
  flightNumber: string | null;
  origin: string | null;
  destination: string | null;
  departureDate: string;
  status: FlightStatus;
}

export interface PendingScheduleAlert extends ScheduleAlert {
  flight: ScheduleAlertFlightSummary;
  relatedEmailId: number | null; // A pending schedule change or cancellation email for the flight
}
