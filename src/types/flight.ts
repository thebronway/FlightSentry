export type SqlBool = 0 | 1;
export type FlightStatus = 'Watching' | 'Booked' | 'Past';
export type FareTier = 'Basic Economy' | 'Standard';
export type CabinClass = 'economy' | 'premium_economy' | 'business' | 'first';
export type SearchMode = 'Route' | 'FlightNumber';
export type TripType = 'one_way' | 'round_trip';
export type DepartureFlexDays = 0 | 1 | 2 | 3;
export type DepartureFlexDirection = 'both' | 'before' | 'after';
export type PriceTrackingDirection = 'drop' | 'increase' | 'both';
export type DegradedFilterType = 'exclude_basic_economy' | 'carry_on_bags' | 'checked_bags';
export type SearchWarningType = 'airline_prices_may_be_missing' | 'matching_trips_may_be_missing';
export type ScraperEngine = 'google' | 'kayak' | 'both';

export interface TrackedFlightLeg {
  airline: string;
  bookingAirline?: string | null;
  flightNumber: string;
  origin: string;
  destination: string;
  pnr?: string | null;
}

export interface IgnoredItineraryRule {
  airline: string;
  flightNumber: string;
  origin?: string | null;
  destination?: string | null;
  label?: string | null;
}

export interface Flight {
  id: number;
  searchMode: SearchMode;
  tripType?: TripType;
  origin?: string | null;
  destination?: string | null;
  departureDate: string; // YYYY-MM-DD
  departureFlexDays?: number; // 0 = exact date, 1..3 = ±/+/- 1..3 days (one-way Route only)
  departureFlexDirection?: DepartureFlexDirection; // 'both' (±N), 'before' (-N), 'after' (+N)
  departureTime?: string | null; // HH:MM (24h)
  arrivalTime?: string | null; // HH:MM (24h)
  arrivalDayOffset?: number | null; // 0 = same day, 1 = next day (+1), etc.
  returnDate?: string | null; // YYYY-MM-DD
  returnDepartureTime?: string | null; // HH:MM (24h)
  returnArrivalTime?: string | null; // HH:MM (24h)
  returnArrivalDayOffset?: number | null; // 0 = same day, 1 = next day (+1), etc.
  airline: string;
  bookingAirline?: string | null;
  flightNumber?: string | null;
  legs?: string | null; // JSON-encoded TrackedFlightLeg[] for multi-leg connecting itineraries
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: string | null; // JSON-encoded TrackedFlightLeg[] for multi-leg connecting return itineraries
  returnOrigin?: string | null; // Only when the return leaves from another airport than the outbound destination
  returnDestination?: string | null; // Only when the return arrives at another airport than the outbound origin
  ignoredItineraries?: string | null; // JSON-encoded IgnoredItineraryRule[] excluded from prices, alerts & charts
  includedAirlines?: string | null; // Comma-separated IATA carrier codes or alliance keys
  excludedAirlines?: string | null; // Comma-separated IATA carrier codes or alliance keys
  pnr?: string | null;
  operatingPnr?: string | null;
  fareTier: FareTier;
  cabinClass: CabinClass;
  passengers?: number;
  carryOnBags?: number;
  checkedBags?: number;
  estimateStandardWithBag?: SqlBool;
  baselinePrice: number;
  purchasePrice?: number | null;
  originalPurchasePrice?: number | null;
  nonFareExtrasAmount?: number | null;
  targetPrice?: number | null;
  currentPrice: number;
  minDropDollar?: number | null;
  minDropPercent?: number | null;
  notes?: string | null;
  scheduleOverride?: string | null; // JSON object for custom schedule cadences
  disableNotifications: SqlBool;
  nextCheckAt: string | null; // ISO DateTime for queue processing (NULL when paused/manual/past)
  status: FlightStatus;
  wasBooked?: SqlBool;
  isPaused: SqlBool;
  createdAt: string;
  updatedAt: string;
  allTimeLow?: number | null;
  allTimeHigh?: number | null;
  latestMetadata?: string | null;
  latestDegradedFilters?: string | null;
  latestSearchWarnings?: string | null;
  latestStandardFareEstimated?: SqlBool | null;
  latestSourceUsed?: string | null;
  latestScraperEngine?: ScraperEngine | null;
  pendingScheduleAlertKind?: 'renumbered' | 'retimed' | 'not_listed' | null; // Computed: newest pending schedule change alert
  earliestDeparture?: string | null; // HH:MM
  latestDeparture?: string | null; // HH:MM
  noRedeye: SqlBool;
  priceTrackingDirection: PriceTrackingDirection;
  minIncreaseDollar?: number | null;
  minIncreasePercent?: number | null;
  maxStops?: number | null;
  currency?: string | null;
  taxesAmount?: number | null;
  taxesCurrency?: string | null;
  monitorRouteAlternatives: SqlBool;
  bookingDate?: string | null; // YYYY-MM-DD
  isManual: SqlBool;
  maxLayoverMinutes?: number | null;
  excludedConnectingAirports?: string | null;
  maxTotalDurationMinutes?: number | null;
}

export type CheckResultStatus = 'Success' | 'SoldOut' | 'Error' | 'RateLimited' | 'Paused';

export type SearchTelemetryKind = 'fare_search' | 'route_lookup';
export type SearchTelemetryStatus = 'searching' | 'failover' | 'completed' | 'failed';

export interface SearchTelemetryItem {
  id: string;
  flightId?: number | null;
  searchKind: SearchTelemetryKind;
  context: string;
  route?: string | null;
  flightNumber?: string | null;
  departureDate?: string | null;
  activeProvider: string;
  providerLabel: string;
  status: SearchTelemetryStatus;
  subStatus?: string | null;
  failoverReason?: string | null;
  previousProvider?: string | null;
  previousProviderLabel?: string | null;
  attemptNumber: number;
  totalProviders: number;
  startedAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

export interface AdapterExecutionOptions {
  onRawPayload?: (raw: unknown) => void;
  minDepartureDate?: string;
  meteredFlexMultiCreditEnabled?: boolean;
  scraperProviderOverride?: 'google' | 'kayak';
  includeScraperRawPayload?: boolean;
}

export interface RouteSegment {
  airline: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
}

export type BookingProviderTier = 'airlines' | 'major_otas' | 'other_otas';

export interface RouteItinerary {
  airline: string;
  airlineName?: string;
  flightNumber?: string;
  origin?: string;
  destination?: string;
  price: number;
  totalPrice?: number;
  departureDate?: string; // YYYY-MM-DD (populated for flexible multi-date windows)
  departureTime?: string;
  arrivalTime?: string;
  duration?: string;
  durationMinutes?: number;
  stops?: number;
  isNonstop?: boolean;
  layoverAirports?: string[];
  maxLayoverMinutes?: number | null;
  legs?: RouteSegment[];
  provider?: 'google' | 'kayak';
  bookingProvider?: string;
  bookingProviderTier?: BookingProviderTier;
  codeshares?: string[];
  departureToken?: string;
  returnAirline?: string;
  returnAirlineName?: string;
  returnFlightNumber?: string;
  returnOrigin?: string;
  returnDestination?: string;
  returnDepartureTime?: string;
  returnArrivalTime?: string;
  returnDuration?: string;
  returnDurationMinutes?: number;
  returnStops?: number;
  returnIsNonstop?: boolean;
  returnLayoverAirports?: string[];
  returnMaxLayoverMinutes?: number | null;
  returnLegs?: RouteSegment[];
  returnCodeshares?: string[];
}

export interface PriceHistory {
  id: number;
  flightId: number;
  price: number;
  status: CheckResultStatus | 'Booked' | string;
  checkedAt: string; // ISO DateTime
  airline?: string | null;
  flightNumber?: string | null;
  metadata?: string | null; // JSON-encoded RouteItinerary[]
  degradedFilters?: string | null; // JSON-encoded DegradedFilterType[]
  searchWarnings?: string | null; // JSON-encoded SearchWarningType[]
  standardFareEstimated?: SqlBool;
  sourceUsed?: string | null;
  scraperEngine?: ScraperEngine | null;
}