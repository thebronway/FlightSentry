import { CabinClass, FareTier, SqlBool, TrackedFlightLeg, TripType } from './flight';

export interface ImapAccount {
  id: number;
  label: string;
  host: string;
  port: number;
  tls: SqlBool;
  username: string;
  encryptedPassword: string;
  folder: string;
  enabled: SqlBool;
  lastUid: number;
  uidValidity?: number | null;
  baselineTimestamp: string;
  lastCheckedAt?: string | null;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ImapAccountPublic = Omit<ImapAccount, 'encryptedPassword'> & {
  hasPassword: boolean;
  maskedPassword: string;
};

export type InboxEmailEventType = 'new_booking' | 'rebook' | 'schedule_change' | 'cancellation';
export type InboxEmailStatus = 'pending' | 'applied' | 'denied';
export type EmailParseConfidence = 'high' | 'medium' | 'low';
export type EmailParserSource = 'schema_org' | 'schema_org_microdata' | 'ics' | 'heuristic';
export type EmailScanLogOutcome = 'queued' | 'duplicate' | 'skipped';

export interface ParsedFlightEmailEvent {
  eventType: InboxEmailEventType;
  tripType?: TripType | null;
  pnr?: string | null;
  operatingPnr?: string | null;
  airline?: string | null;
  flightNumber?: string | null;
  legs?: TrackedFlightLeg[] | null;
  origin?: string | null;
  destination?: string | null;
  departureDate?: string | null; // YYYY-MM-DD
  departureTime?: string | null; // HH:MM
  arrivalTime?: string | null; // HH:MM
  returnDate?: string | null; // YYYY-MM-DD
  returnDepartureTime?: string | null; // HH:MM
  returnArrivalTime?: string | null; // HH:MM
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: TrackedFlightLeg[] | null;
  returnOrigin?: string | null;
  returnDestination?: string | null;
  cabinClass?: CabinClass | null;
  fareTier?: FareTier | null;
  price?: number | null;
  nonFareExtrasAmount?: number | null;
  currency?: string | null;
  isPoints?: SqlBool;
  taxesAmount?: number | null;
  taxesCurrency?: string | null;
  transactionDate?: string | null; // YYYY-MM-DD
  confidence: EmailParseConfidence;
  parserSource: EmailParserSource;
}

export interface InboxEmailItem {
  id: number;
  accountId: number | null;
  accountLabel: string;
  messageId?: string | null;
  emailSubject?: string | null;
  emailFrom?: string | null;
  emailDate?: string | null;
  eventType: InboxEmailEventType;
  dedupeKey: string;
  pnr?: string | null;
  operatingPnr?: string | null;
  airline?: string | null;
  flightNumber?: string | null;
  legs?: string | null; // JSON-encoded TrackedFlightLeg[]
  origin?: string | null;
  destination?: string | null;
  tripType?: TripType;
  departureDate?: string | null;
  departureTime?: string | null;
  arrivalTime?: string | null;
  returnDate?: string | null;
  returnDepartureTime?: string | null;
  returnArrivalTime?: string | null;
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: string | null; // JSON-encoded TrackedFlightLeg[]
  returnOrigin?: string | null;
  returnDestination?: string | null;
  cabinClass?: CabinClass | null;
  fareTier?: FareTier | null;
  price?: number | null;
  nonFareExtrasAmount?: number | null;
  currency?: string | null;
  isPoints: SqlBool;
  taxesAmount?: number | null;
  taxesCurrency?: string | null;
  transactionDate?: string | null;
  matchedFlightId?: number | null;
  confidence: EmailParseConfidence;
  parserSource: EmailParserSource;
  status: InboxEmailStatus;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface EmailScanLog {
  id: number;
  accountId: number | null;
  accountLabel: string;
  messageId?: string | null;
  emailSubject?: string | null;
  emailFrom?: string | null;
  outcome: EmailScanLogOutcome;
  reason: string;
  eventsCount: number;
  scannedAt: string;
}

export type EmailClassificationRule =
  | 'subject_cancellation'
  | 'subject_schedule_change'
  | 'subject_booking_confirmation'
  | 'body_cancellation'
  | 'body_schedule_change'
  | 'body_booking_confirmation'
  | 'schema_org_status_cancelled'
  | 'schema_org_status_rescheduled'
  | 'ics_method_or_status_cancel'
  | 'excluded_non_actionable'
  | 'no_event_signal';

export interface EmailClassificationTrace {
  eventType: InboxEmailEventType | null;
  decidingRule: EmailClassificationRule;
  explanation: string;
  subjectSignals: string[];
  bodySignals: string[];
  suppressedBoilerplateSignals: string[];
  boilerplateCutHeading: string | null;
}

export interface EmailCandidateLegDiagnostic {
  legIndex: number;
  parserSource: EmailParserSource;
  rawEventType: InboxEmailEventType;
  finalEventType: InboxEmailEventType | 'dropped_non_material_schedule_change';
  origin: string | null;
  destination: string | null;
  departureDate: string | null;
  airline: string | null;
  flightNumber: string | null;
  pnr: string | null;
  price: number | null;
  currency: string | null;
  passedCompletenessGate: boolean;
  missingRequiredFields: string[];
  matchedFlightId: number | null;
  correlationNote: string;
}

export interface EmailDevDiagnosticTrace {
  knownTravelSender: boolean;
  selfEmailBlocked: boolean;
  tiersEvaluated: {
    schemaOrgCount: number;
    icsAttachmentCount: number;
    icsEventsCount: number;
    heuristicEventsCount: number;
  };
  classification: EmailClassificationTrace;
  candidateLegs: EmailCandidateLegDiagnostic[];
  itineraryWindowPreview: string | null;
  paymentWindowPreview: string | null;
}

export interface EmailParseDiagnosticResult {
  messageId: string | null;
  subject: string | null;
  fromAddress: string | null;
  effectiveFromAddress: string | null;
  senderDomain: string;
  resolvedCarrier: string | null;
  emailDate: string | null;
  effectiveTransactionDate: string | null;
  unwrappedRfc822: boolean;
  icsAttachmentsCount: number;
  parserTierHit: EmailParserSource | 'none';
  events: Array<
    ParsedFlightEmailEvent & {
      matchedFlightId: number | null;
      dedupeKey: string;
      alreadyInInbox: boolean;
    }
  >;
  skipReason: string | null;
  devTrace?: EmailDevDiagnosticTrace;
}