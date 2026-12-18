import { CabinClass, CheckResultStatus, DegradedFilterType, DepartureFlexDays, DepartureFlexDirection, FareTier, RouteItinerary, ScraperEngine, SearchMode, TrackedFlightLeg, TripType } from '@/types';
import { ScraperEngineKey, ScraperHealthResponse } from '@/utils/openFareScraperHealth';
import { OpenFareScraperVersionEvaluation } from '@/utils/openFareScraperVersion';

export type OfsSuiteMode = 'smoke' | 'standard' | 'extended' | 'full';
export type OfsAssertionStatus = 'pass' | 'warn' | 'fail';

export interface OfsSuiteModeMeta {
  id: OfsSuiteMode;
  label: string;
  shortLabel: string;
  queryCount: number;
  estimatedDuration: string;
  description: string;
}

export interface OfsAssertionItem {
  id: string;
  label: string;
  status: OfsAssertionStatus;
  detail: string;
}

export interface OfsTestCaseExpectation {
  expectedEngine?: 'google' | 'kayak' | 'any';
  expectRoundTripSlice?: boolean;
  expectMultiDateCount?: number;
  expectPassengerScaling?: number;
  expectStandardBagProxy?: boolean;
  expectZeroBasicDegradation?: boolean;
  expectMaxStops?: number;
  expectAllowedCarriers?: string[];
  expectExcludedCarriers?: string[];
  expectCurrency?: string;
  expectProvenanceOrCodeshares?: boolean;
  allowSoldOutAsWarn?: boolean;
}

export interface OfsTestCaseInput {
  id: string;
  title: string;
  category: string;
  description: string;
  tier: OfsSuiteMode;
  searchMode: SearchMode;
  tripType: TripType;
  origin: string;
  destination: string;
  departureDate: string;
  departureFlexDays?: DepartureFlexDays;
  departureFlexDirection?: DepartureFlexDirection;
  returnDate?: string | null;
  cabinClass: CabinClass;
  fareTier: FareTier;
  passengers: number;
  carryOnBags: number;
  checkedBags: number;
  estimateStandardWithBag?: boolean;
  currency?: string | null;
  maxStops?: number | null;
  airline?: string | null;
  flightNumber?: string | null;
  legs?: TrackedFlightLeg[] | null;
  returnAirline?: string | null;
  returnFlightNumber?: string | null;
  returnLegs?: TrackedFlightLeg[] | null;
  includedAirlines?: string | null;
  excludedAirlines?: string | null;
  monitorRouteAlternatives?: boolean;
  providerOverride?: ScraperEngineKey | null;
  includeRawDom?: boolean;
  expectations?: OfsTestCaseExpectation;
}

export interface OfsCredentialOverrides {
  scraperUrl?: string | null;
  apiKey?: string | null;
}

export interface OfsHealthDiagnosticResponse {
  action: 'health';
  executedAt: string;
  durationMs: number;
  credentialSource: 'saved' | 'temporary';
  reachable: boolean;
  overallStatus: OfsAssertionStatus;
  health: ScraperHealthResponse | null;
  versionEvaluation: OpenFareScraperVersionEvaluation | null;
  readyEngines: ScraperEngineKey[];
  errorMessage: string | null;
  assertions: OfsAssertionItem[];
}

export interface OfsScrapeDiagnosticResponse {
  action: 'scrape';
  executedAt: string;
  caseId: string;
  title: string;
  durationMs: number;
  credentialSource: 'saved' | 'temporary';
  quotaIncremented: boolean;
  adapterStatus: CheckResultStatus;
  overallStatus: OfsAssertionStatus;
  lowestPrice: number | null;
  totalGroupPrice: number | null;
  currency: string;
  leadingAirline: string | null;
  leadingFlightNumber: string | null;
  scraperEngine: ScraperEngine | null;
  failbackUsed: boolean;
  failbackReasons: string[];
  degradedFilters: DegradedFilterType[];
  standardFareEstimated: boolean;
  navigationsRun: number | null;
  jitterMs: number | null;
  requestedDates: string[];
  rawItineraryCount: number;
  matchedItineraryCount: number;
  itineraries: RouteItinerary[];
  errorMessage: string | null;
  assertions: OfsAssertionItem[];
  rawPayload: unknown;
}

export type OfsDiagnosticResponse = OfsHealthDiagnosticResponse | OfsScrapeDiagnosticResponse;