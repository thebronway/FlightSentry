import { Flight, RouteItinerary, RouteSegment, AdapterExecutionOptions } from '../../types';
import { DataSourceResult } from './datasource';
import { normalizeAirlineCode, getAirlineName, cleanFlightNumber, expandAlliancesToAirlines } from '../../utils/airline';
import { resolveToAirportList } from '../../utils/coLocations';
import { evaluateOpenFareScraperVersion } from '../../utils/openFareScraperVersion';
import { computeScraperTimeoutMs, evaluateScraperReadiness, ScraperHealthResponse } from '../../utils/openFareScraperHealth';
import { normalizeDegradedFilters } from '../../utils/degradedFilters';
import { normalizeReturnAirports } from '../../utils/returnAirports';
import { NO_MATCHING_TRIPS_LISTED, normalizeSearchWarnings } from '../../utils/searchWarnings';
import { normalizeScraperEngine } from '../../utils/scraperEngine';
import { resolveEffectiveBaggageForQuery } from '../../utils/standardFareEstimation';
import { expandFlexDateWindow, extractItineraryDepartureDate, normalizeDepartureFlexDays } from '../../utils/flexDates';
import { parseFlightLegs, getLegUniqueCarriers } from '../../utils/flightLegs';
import { pinnedFetch } from '../ssrfDnsGuard';
import { redactProviderSecrets } from './secretRedaction';
import { matchAndFilterItineraries } from './itineraryMatcher';
import { isConclusiveFlightList } from './flightListCompleteness';

export type { EngineHealthTelemetry, EnginePacingTelemetry, ScraperAnnouncementItem, ScraperEngineKey, ScraperHealthResponse, ScraperRoutingMode, UsageQuotaStats } from '../../utils/openFareScraperHealth';

export interface ScraperLegInput {
  airline: string;
  bookingAirline?: string | null;
  flightNumber: string;
  origin: string;
  destination: string;
}

const MAX_SCRAPER_AIRLINE_FILTER_ITEMS = 20;

function toScraperLegInputs(legs: ReturnType<typeof parseFlightLegs>): ScraperLegInput[] {
  return legs.map((leg) => ({
    airline: leg.airline,
    ...(leg.bookingAirline ? { bookingAirline: leg.bookingAirline } : {}),
    flightNumber: leg.flightNumber,
    origin: leg.origin,
    destination: leg.destination,
  }));
}

export interface ScraperQueryRequest {
  origin: string | string[];
  destination: string | string[];
  departureDate: string;
  departureDates?: string[];
  departureFlexDays?: 0 | 1 | 2 | 3;
  returnDate?: string;
  returnOrigin?: string[];
  returnDestination?: string[];
  cabinClass?: 'economy' | 'premium_economy' | 'business' | 'first';
  fareTier?: 'Basic' | 'Standard';
  currency?: string;
  passengers?: number;
  carryOnBags?: number;
  checkedBags?: number;
  provider?: 'google' | 'kayak';
  maxStops?: number;
  airline?: string;
  flightNumber?: string;
  legs?: ScraperLegInput[];
  returnAirline?: string;
  returnFlightNumber?: string;
  returnLegs?: ScraperLegInput[];
  includedAirlines?: string[];
  excludedAirlines?: string[];
  includeRaw?: boolean;
}

export interface ScraperSegment {
  airline: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
}

export interface ScraperItinerary {
  airline: string;
  airlineName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  price: number;
  totalPrice?: number;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  durationMinutes: number;
  stops: number;
  isNonstop: boolean;
  layoverAirports: string[];
  maxLayoverMinutes?: number | null;
  legs?: ScraperSegment[];
  returnSlice?: ScraperReturnSlice;
  provider?: 'google' | 'kayak';
  bookingProvider?: string;
  bookingProviderTier?: 'airlines' | 'major_otas' | 'other_otas';
  codeshares?: string[];
}

export interface ScraperReturnSlice {
  airline: string;
  airlineName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  durationMinutes: number;
  stops: number;
  isNonstop: boolean;
  layoverAirports: string[];
  maxLayoverMinutes?: number | null;
  legs?: ScraperSegment[];
  codeshares?: string[];
}

export interface ScraperQueryResponse {
  status: 'Success' | 'SoldOut' | 'RateLimited' | 'Paused' | 'Error';
  price: number | null;
  totalPrice?: number | null;
  currency: string;
  leadingAirline: string | null;
  leadingFlightNumber: string | null;
  itineraries: ScraperItinerary[];
  errorMessage: string | null;
  meta: {
    durationMs: number;
    retryAfter: string | null;
    rawPayload: string | null;
    tripType?: 'one_way' | 'round_trip';
    provider?: 'google' | 'kayak' | 'both';
    failbackUsed?: boolean;
    failbackReasons?: string[];
    degradedFilters?: Array<'exclude_basic_economy' | 'carry_on_bags' | 'checked_bags'>;
    warnings?: string[];
    jitterMs?: number;
    navigationsRun?: number;
    passengers?: number;
    carryOnBags?: number;
    checkedBags?: number;
    requestedDates?: string[];
    returnDate?: string | null;
  };
}

export class ScraperHttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ScraperHttpError';
    this.statusCode = statusCode;
  }
}

export function redactScraperSecrets(value: string): string {
  return redactProviderSecrets(value);
}

function mapScraperItinerariesToRouteItineraries(
  rawItineraries: ScraperItinerary[],
  fallbackDepartureDate: string,
  metaProvider?: 'google' | 'kayak' | 'both'
): RouteItinerary[] {
  return rawItineraries
    .filter((it) => typeof it.price === 'number' && it.price > 0)
    .map((it): RouteItinerary => {
      const code = normalizeAirlineCode(it.airline || it.airlineName || '', it.flightNumber);
      const resolvedCode = code !== 'UN' ? code : (it.airline || 'UN').trim().toUpperCase();
      const flightNum = cleanFlightNumber(it.flightNumber || '', resolvedCode);
      const stops =
        typeof it.stops === 'number' ? it.stops : Math.max(0, (it.legs?.length || 1) - 1);

      const mappedLegs: RouteSegment[] | undefined = Array.isArray(it.legs)
        ? it.legs.map((leg) => {
            const legCode = normalizeAirlineCode(leg.airline || '', leg.flightNumber);
            const resolvedLegCode =
              legCode !== 'UN' ? legCode : (leg.airline || '').trim().toUpperCase();
            return {
              airline: resolvedLegCode,
              flightNumber:
                cleanFlightNumber(leg.flightNumber || '', resolvedLegCode) ||
                (leg.flightNumber || '').trim(),
              origin: (leg.origin || '').trim().toUpperCase(),
              destination: (leg.destination || '').trim().toUpperCase(),
              departureTime: leg.departureTime,
              arrivalTime: leg.arrivalTime,
              durationMinutes: leg.durationMinutes,
            };
          })
        : undefined;

      const durationMins =
        typeof it.durationMinutes === 'number' ? it.durationMinutes : undefined;
      const resolvedDepDate =
        extractItineraryDepartureDate(
          { departureTime: it.departureTime, legs: mappedLegs },
          fallbackDepartureDate
        ) || undefined;

      return {
        airline: resolvedCode,
        airlineName: (it.airlineName || '').trim() || getAirlineName(resolvedCode),
        flightNumber: flightNum || undefined,
        origin: it.origin ? it.origin.trim().toUpperCase() : undefined,
        destination: it.destination ? it.destination.trim().toUpperCase() : undefined,
        price: it.price,
        ...(resolvedDepDate ? { departureDate: resolvedDepDate } : {}),
        departureTime: it.departureTime,
        arrivalTime: it.arrivalTime,
        duration:
          it.duration ||
          (durationMins !== undefined
            ? `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`
            : undefined),
        durationMinutes: durationMins,
        stops,
        isNonstop: typeof it.isNonstop === 'boolean' ? it.isNonstop : stops === 0,
        layoverAirports:
          Array.isArray(it.layoverAirports) && it.layoverAirports.length > 0
            ? it.layoverAirports
                .map((c) => c.trim().toUpperCase())
                .filter((c) => c.length === 3)
            : undefined,
        maxLayoverMinutes: it.maxLayoverMinutes ?? null,
        legs: mappedLegs,
        ...(typeof it.totalPrice === 'number' && it.totalPrice > 0
          ? { totalPrice: it.totalPrice }
          : {}),
        ...(it.provider === 'google' || it.provider === 'kayak'
          ? { provider: it.provider }
          : metaProvider === 'google' || metaProvider === 'kayak'
          ? { provider: metaProvider }
          : {}),
        ...(typeof it.bookingProvider === 'string' && it.bookingProvider.trim()
          ? { bookingProvider: it.bookingProvider.trim() }
          : {}),
        ...(it.bookingProviderTier === 'airlines' ||
        it.bookingProviderTier === 'major_otas' ||
        it.bookingProviderTier === 'other_otas'
          ? { bookingProviderTier: it.bookingProviderTier }
          : {}),
        ...(Array.isArray(it.codeshares) && it.codeshares.length > 0
          ? {
              codeshares: Array.from(
                new Set(
                  it.codeshares
                    .map((cs) =>
                      typeof cs === 'string' ? cs.trim().toUpperCase().replace(/\s+/g, '') : ''
                    )
                    .filter(Boolean)
                )
              ),
            }
          : {}),
        ...(it.returnSlice
          ? (() => {
              const rs = it.returnSlice;
              const retCode = normalizeAirlineCode(
                rs.airline || rs.airlineName || '',
                rs.flightNumber
              );
              const resolvedRetCode =
                retCode !== 'UN' ? retCode : (rs.airline || 'UN').trim().toUpperCase();
              const retFlightNum = cleanFlightNumber(rs.flightNumber || '', resolvedRetCode);
              const retStops =
                typeof rs.stops === 'number'
                  ? rs.stops
                  : Math.max(0, (rs.legs?.length || 1) - 1);
              const mappedRetLegs: RouteSegment[] | undefined = Array.isArray(rs.legs)
                ? rs.legs.map((leg) => {
                    const legCode = normalizeAirlineCode(leg.airline || '', leg.flightNumber);
                    const resolvedLegCode =
                      legCode !== 'UN' ? legCode : (leg.airline || '').trim().toUpperCase();
                    return {
                      airline: resolvedLegCode,
                      flightNumber:
                        cleanFlightNumber(leg.flightNumber || '', resolvedLegCode) ||
                        (leg.flightNumber || '').trim(),
                      origin: (leg.origin || '').trim().toUpperCase(),
                      destination: (leg.destination || '').trim().toUpperCase(),
                      departureTime: leg.departureTime,
                      arrivalTime: leg.arrivalTime,
                      durationMinutes: leg.durationMinutes,
                    };
                  })
                : undefined;

              return {
                returnAirline: resolvedRetCode,
                returnAirlineName: (rs.airlineName || '').trim() || getAirlineName(resolvedRetCode),
                returnFlightNumber: retFlightNum || undefined,
                returnOrigin: rs.origin ? rs.origin.trim().toUpperCase() : undefined,
                returnDestination: rs.destination
                  ? rs.destination.trim().toUpperCase()
                  : undefined,
                returnDepartureTime: rs.departureTime,
                returnArrivalTime: rs.arrivalTime,
                returnDuration: rs.duration,
                returnDurationMinutes:
                  typeof rs.durationMinutes === 'number' ? rs.durationMinutes : undefined,
                returnStops: retStops,
                returnIsNonstop:
                  typeof rs.isNonstop === 'boolean' ? rs.isNonstop : retStops === 0,
                returnLayoverAirports:
                  Array.isArray(rs.layoverAirports) && rs.layoverAirports.length > 0
                    ? rs.layoverAirports
                        .map((c) => c.trim().toUpperCase())
                        .filter((c) => c.length === 3)
                    : undefined,
                returnMaxLayoverMinutes: rs.maxLayoverMinutes ?? null,
                returnLegs: mappedRetLegs,
                ...(Array.isArray(rs.codeshares) && rs.codeshares.length > 0
                  ? {
                      returnCodeshares: Array.from(
                        new Set(
                          rs.codeshares
                            .map((cs) =>
                              typeof cs === 'string'
                                ? cs.trim().toUpperCase().replace(/\s+/g, '')
                                : ''
                            )
                            .filter(Boolean)
                        )
                      ),
                    }
                  : {}),
              };
            })()
          : {}),
      };
    });
}

function normalizeScraperBaseUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
    throw new Error('Invalid OpenFareScraper URL: must use http or https without credentials');
  }
  return rawUrl.trim().replace(/\/+$/, '');
}

export async function checkScraperHealth(
  baseUrl: string,
  apiKey: string
): Promise<ScraperHealthResponse> {
  const normalizedBaseUrl = normalizeScraperBaseUrl(baseUrl);
  const cleanKey = apiKey.trim();

  let res: Response;
  try {
    res = await pinnedFetch(`${normalizedBaseUrl}/api/v1/health`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanKey}`,
        Accept: 'application/json',
      },
      timeoutMs: 5_000,
    });
  } catch (err: any) {
    const rawMsg = err?.message || String(err);
    throw new Error(redactScraperSecrets(`Health check request failed: ${rawMsg}`));
  }

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    const detail =
      payload?.errorMessage || payload?.error || payload?.message || `HTTP ${res.status}`;
    throw new ScraperHttpError(
      res.status,
      redactScraperSecrets(`Health check failed (HTTP ${res.status}): ${detail}`)
    );
  }

  if (!payload || typeof payload !== 'object' || typeof payload.state !== 'string') {
    throw new Error('Invalid health telemetry response from OpenFareScraper');
  }

  return payload as ScraperHealthResponse;
}

export const checkOpenFareScraperPrice = async (
  flight: Flight,
  baseUrl?: string | null,
  apiKey?: string | null,
  currency: string = 'USD',
  options?: AdapterExecutionOptions
): Promise<DataSourceResult> => {
  const trimmedUrl = (baseUrl || '').trim();
  const trimmedKey = (apiKey || '').trim();

  if (!trimmedUrl || !trimmedKey) {
    console.error('[OpenFareScraper] Base URL or API key is missing or not configured.');
    return {
      price: null,
      status: 'Error',
      errorMessage: 'OpenFareScraper URL or API key is missing or not configured.',
    };
  }

  if (!flight.origin || !flight.destination) {
    console.error(
      `[OpenFareScraper] Validation failed: Origin and Destination are required. (Flight ID: ${flight.id})`
    );
    return {
      price: null,
      status: 'Error',
      errorMessage: 'Origin and Destination are required.',
    };
  }

  let normalizedBaseUrl: string;
  try {
    normalizedBaseUrl = normalizeScraperBaseUrl(trimmedUrl);
  } catch (urlErr: any) {
    return {
      price: null,
      status: 'Error',
      errorMessage: redactScraperSecrets(urlErr?.message || 'Invalid OpenFareScraper URL'),
    };
  }

  // 1. Pre-flight health, version & quota gate (5,000 ms timeout)
  let health: ScraperHealthResponse;
  try {
    health = await checkScraperHealth(normalizedBaseUrl, trimmedKey);
  } catch (healthErr: any) {
    const safeMsg = redactScraperSecrets(healthErr?.message || 'OpenFareScraper health check failed');
    console.warn(`[OpenFareScraper] Pre-flight health check failed: ${safeMsg}`);
    return {
      price: null,
      status: 'Error',
      errorMessage: safeMsg,
    };
  }

  const versionEval = evaluateOpenFareScraperVersion(health.version);
  if (versionEval.isBlocked) {
    const blockMsg =
      versionEval.message ||
      `OpenFareScraper version is below minimum required v${versionEval.minVersion}.`;
    console.error(`[OpenFareScraper] Blocking scrape due to unsupported version: ${blockMsg}`);
    return {
      price: null,
      status: 'Error',
      errorMessage: blockMsg,
    };
  }

  if (versionEval.status === 'outdated' && versionEval.message) {
    console.warn(`[OpenFareScraper] ${versionEval.message}`);
  }

  const returnAirports = normalizeReturnAirports(flight);

  const readiness = evaluateScraperReadiness(health);
  if (!readiness.ready) {
    const safeReason = readiness.reason ? redactScraperSecrets(readiness.reason) : null;
    if (readiness.status === 'paused') {
      console.log(`[OpenFareScraper] Skipping scrape because remote service is paused.`);
      return {
        price: null,
        status: 'Paused',
        errorMessage: safeReason
          ? `OpenFareScraper is paused: ${safeReason}`
          : 'OpenFareScraper is globally paused',
      };
    }

    const reasonSuffix = safeReason ? `: ${safeReason}` : '';
    const retrySuffix = readiness.retryAfter ? ` (retry after ${readiness.retryAfter})` : '';
    const prefix =
      readiness.status === 'cooldown'
        ? 'OpenFareScraper cooldown active'
        : 'OpenFareScraper rate limit / rolling quota reached';
    return {
      price: null,
      status: 'RateLimited',
      errorMessage: `${prefix}${reasonSuffix}${retrySuffix}`,
    };
  }

  // 2. Build /api/v1/scrape request payload
  const origins = resolveToAirportList(flight.origin).slice(0, 8);
  const destinations = resolveToAirportList(flight.destination).slice(0, 8);

  if (origins.length === 0 || destinations.length === 0) {
    return {
      price: null,
      status: 'Error',
      errorMessage: 'Unable to resolve valid IATA airport codes for origin or destination.',
    };
  }

  const providerOverride = options?.scraperProviderOverride;
  const willRouteKayakOnly =
    providerOverride === 'kayak' ||
    (providerOverride !== 'google' &&
      (health.routingMode === 'kayak_only' ||
        (readiness.readyEngines.length === 1 && readiness.readyEngines[0] === 'kayak')));
  const baggage = resolveEffectiveBaggageForQuery(flight, {
    forceNativeBasicUnavailable: willRouteKayakOnly,
  });

  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });
  const flexDates =
    !isRoundTrip && flexDays > 0
      ? expandFlexDateWindow(flight.departureDate, flexDays, {
          minDate: options?.minDepartureDate,
          direction: flight.departureFlexDirection,
        })
      : [];
  const activeCurrency = (currency || flight.currency || 'USD').trim().toUpperCase();
  const payload: ScraperQueryRequest = {
    origin: origins,
    destination: destinations,
    departureDate: flight.departureDate,
    ...(flexDates.length > 1 ? { departureDates: flexDates } : {}),
    ...(isRoundTrip && flight.returnDate ? { returnDate: flight.returnDate } : {}),
    ...(isRoundTrip && returnAirports.returnOrigin
      ? { returnOrigin: resolveToAirportList(returnAirports.returnOrigin).slice(0, 8) }
      : {}),
    ...(isRoundTrip && returnAirports.returnDestination
      ? { returnDestination: resolveToAirportList(returnAirports.returnDestination).slice(0, 8) }
      : {}),
    cabinClass: flight.cabinClass || 'economy',
    fareTier: flight.fareTier === 'Basic Economy' ? 'Basic' : 'Standard',
    currency: activeCurrency,
    passengers: baggage.passengers,
    carryOnBags: baggage.carryOnBags,
    checkedBags: baggage.effectiveCheckedBags,
    ...(providerOverride ? { provider: providerOverride } : {}),
    includeRaw: options?.includeScraperRawPayload ?? Boolean(options?.onRawPayload),
  };

  if (flight.searchMode === 'Route') {
    if (flight.maxStops !== undefined && flight.maxStops !== null && flight.maxStops > 0 && flight.maxStops <= 2) {
      payload.maxStops = flight.maxStops;
    }

    const includeSet = new Set<string>(expandAlliancesToAirlines(flight.includedAirlines));
    if (flight.airline && flight.airline.toUpperCase() !== 'ALL') {
      const normalizedTarget = normalizeAirlineCode(flight.airline);
      if (normalizedTarget && normalizedTarget !== 'UN') {
        includeSet.add(normalizedTarget);
      }
    }
    if (includeSet.size > 0 && includeSet.size <= MAX_SCRAPER_AIRLINE_FILTER_ITEMS) {
      payload.includedAirlines = Array.from(includeSet);
    }

    const excludeSet = new Set<string>(expandAlliancesToAirlines(flight.excludedAirlines));
    if (excludeSet.size > 0) {
      payload.excludedAirlines = Array.from(excludeSet).slice(0, MAX_SCRAPER_AIRLINE_FILTER_ITEMS);
    }
  } else if (flight.searchMode === 'FlightNumber' && flight.monitorRouteAlternatives !== 1) {
    const trackedLegs = parseFlightLegs(flight.legs);
    if (trackedLegs.length >= 2) {
      payload.legs = toScraperLegInputs(trackedLegs);
      const legCarriers = getLegUniqueCarriers(trackedLegs);
      if (legCarriers.length > 0) {
        payload.includedAirlines = legCarriers.slice(0, MAX_SCRAPER_AIRLINE_FILTER_ITEMS);
      }
    } else {
      const targetCode = flight.airline
        ? normalizeAirlineCode(flight.airline, flight.flightNumber || undefined)
        : '';
      if (targetCode && targetCode !== 'UN') {
        payload.airline = targetCode;
      }
      if (flight.flightNumber) {
        const cleanedNum = cleanFlightNumber(flight.flightNumber, targetCode || undefined);
        if (cleanedNum) {
          payload.flightNumber = cleanedNum;
        }
      }
    }

    if (isRoundTrip) {
      const trackedReturnLegs = parseFlightLegs(flight.returnLegs);
      if (trackedReturnLegs.length >= 2) {
        payload.returnLegs = toScraperLegInputs(trackedReturnLegs);
        const retCarriers = getLegUniqueCarriers(trackedReturnLegs);
        const merged = Array.from(new Set([...(payload.includedAirlines || []), ...retCarriers]));
        if (merged.length > 0) payload.includedAirlines = merged;
      } else {
        const retCode = flight.returnAirline
          ? normalizeAirlineCode(flight.returnAirline, flight.returnFlightNumber || undefined)
          : '';
        if (retCode && retCode !== 'UN') {
          payload.returnAirline = retCode;
        }
        if (flight.returnFlightNumber) {
          const cleanedRetNum = cleanFlightNumber(flight.returnFlightNumber, retCode || undefined);
          if (cleanedRetNum) {
            payload.returnFlightNumber = cleanedRetNum;
          }
        }
      }
    }
  }

  // 3. Execute POST /api/v1/scrape with dynamic pacing-scaled timeout
  const baseEngineNavs = providerOverride
    ? 1
    : health.routingMode === 'both' || health.googleFailbackToKayak
    ? 2
    : 1;
  const expectedNavCount =
    flexDates.length > 1
      ? providerOverride === 'kayak' || health.routingMode === 'kayak_only'
        ? 1
        : flexDates.length
      : isRoundTrip
      ? baseEngineNavs * 2
      : providerOverride
      ? 1
      : undefined;
  const scrapeTimeoutMs = computeScraperTimeoutMs(health, {
    ...(expectedNavCount !== undefined ? { navigationCount: expectedNavCount } : {}),
  });
  console.log(
    `[OpenFareScraper] Querying [${origins.join(',')}] -> [${destinations.join(',')}] on ${
      flexDates.length > 1 ? `${flexDates[0]}..${flexDates[flexDates.length - 1]} (${flexDates.length} dates)` : flight.departureDate
    } (timeout=${scrapeTimeoutMs}ms)`
  );

  let res: Response;
  try {
    res = await pinnedFetch(`${normalizedBaseUrl}/api/v1/scrape`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      timeoutMs: scrapeTimeoutMs,
    });
  } catch (err: any) {
    const safeMsg = redactScraperSecrets(err?.message || String(err));
    console.error(`[OpenFareScraper] Scrape request exception: ${safeMsg}`);
    return {
      price: null,
      status: 'Error',
      errorMessage: `OpenFareScraper request failed: ${safeMsg}`,
    };
  }

  let body: ScraperQueryResponse | null = null;
  try {
    body = (await res.json()) as ScraperQueryResponse;
    if (body) {
      options?.onRawPayload?.(body);
    }
  } catch {
    // Non-JSON upstream error
  }

  // Handle HTTP 503 / Paused cleanly without tripping circuit breaker
  if (res.status === 503 || body?.status === 'Paused') {
    const safeMsg = redactScraperSecrets(
      body?.errorMessage || 'OpenFareScraper is globally paused (HTTP 503)'
    );
    return {
      price: null,
      status: 'Paused',
      errorMessage: safeMsg,
    };
  }

  // Handle HTTP 429 / RateLimited cleanly without tripping FlightSentry's global circuit breaker
  if (res.status === 429 || body?.status === 'RateLimited') {
    const retryAfter = body?.meta?.retryAfter || res.headers.get('Retry-After');
    const baseMsg = redactScraperSecrets(
      body?.errorMessage || 'OpenFareScraper rate limit or cooldown active (HTTP 429)'
    );
    const retrySuffix = retryAfter && !baseMsg.includes(retryAfter) ? ` (retry after ${retryAfter})` : '';
    return {
      price: null,
      status: 'RateLimited',
      errorMessage: `${baseMsg}${retrySuffix}`,
    };
  }

  if (!res.ok || body?.status === 'Error') {
    const safeMsg = redactScraperSecrets(
      body?.errorMessage || `OpenFareScraper HTTP ${res.status}`
    );
    console.error(`[OpenFareScraper] Error response: ${safeMsg}`);
    return {
      price: null,
      status: 'Error',
      errorMessage: safeMsg,
    };
  }

  const rawItineraries = Array.isArray(body?.itineraries) ? body.itineraries : [];
  const engineSummary = body?.meta?.provider
    ? ` via ${body.meta.provider}${body.meta.failbackUsed ? ' (failback)' : ''}`
    : '';
  const navSummary =
    typeof body?.meta?.navigationsRun === 'number'
      ? ` [navs=${body.meta.navigationsRun}, jitter=${body.meta.jitterMs ?? 0}ms]`
      : '';
  console.log(
    `[OpenFareScraper] Returned ${rawItineraries.length} itineraries${engineSummary}${navSummary}`
  );

  const searchWarnings = normalizeSearchWarnings(body?.meta?.warnings);
  let effectiveScraperEngine = normalizeScraperEngine(body?.meta?.provider);
  let effectiveFailbackUsed = Boolean(body?.meta?.failbackUsed);
  let effectiveFailbackReasons: string[] = Array.isArray(body?.meta?.failbackReasons)
    ? body.meta.failbackReasons.filter(
        (reason): reason is string => typeof reason === 'string' && reason.trim().length > 0
      )
    : [];

  if (body?.status === 'SoldOut' || rawItineraries.length === 0) {
    return {
      price: null,
      status: 'SoldOut',
      ...(effectiveScraperEngine ? { scraperEngine: effectiveScraperEngine } : {}),
      ...(effectiveFailbackUsed ? { failbackUsed: true } : {}),
      ...(effectiveFailbackReasons.length > 0 ? { failbackReasons: effectiveFailbackReasons } : {}),
      ...(searchWarnings.length > 0 ? { searchWarnings } : {}),
      errorMessage: redactScraperSecrets(
        body?.errorMessage ||
          (searchWarnings.includes('matching_trips_may_be_missing')
            ? NO_MATCHING_TRIPS_LISTED
            : 'OpenFareScraper returned 0 matching flight itineraries for this route and date')
      ),
    };
  }

  // 4. Map ScraperItinerary[] to RouteItinerary[] preserving maxLayoverMinutes and legs
  const parsedItineraries = mapScraperItinerariesToRouteItineraries(
    rawItineraries,
    flight.departureDate,
    body?.meta?.provider
  );

  // 5. Match specific flight number / multi-leg itinerary or filter route candidates
  const listComplete = isConclusiveFlightList(flight, body?.meta);
  let matched = matchAndFilterItineraries(flight, parsedItineraries, {
    providerLabel: 'OpenFareScraper',
    listComplete,
  });
  let effectiveDegradedRaw = body?.meta?.degradedFilters;

  // When dual-tracking (monitorRouteAlternatives === 1) omitted carrier/leg filters on the
  // broad route scrape, an airline's specific connecting itinerary may sit past page 1 on
  // KAYAK/Google. Run one targeted carrier/leg scrape on OpenFareScraper and merge it with
  // the already-captured route alternatives before failing over to a metered API.
  if (
    matched.status === 'SoldOut' &&
    flight.searchMode === 'FlightNumber' &&
    flight.monitorRouteAlternatives === 1
  ) {
    const targetedPayload: ScraperQueryRequest = {
      ...payload,
      includeRaw: false,
    };

    const trackedLegs = parseFlightLegs(flight.legs);
    if (trackedLegs.length >= 2) {
      targetedPayload.legs = toScraperLegInputs(trackedLegs);
      const legCarriers = getLegUniqueCarriers(trackedLegs);
      if (legCarriers.length > 0) {
        targetedPayload.includedAirlines = legCarriers.slice(0, MAX_SCRAPER_AIRLINE_FILTER_ITEMS);
      }
    } else {
      const targetCode = flight.airline
        ? normalizeAirlineCode(flight.airline, flight.flightNumber || undefined)
        : '';
      if (targetCode && targetCode !== 'UN') {
        targetedPayload.airline = targetCode;
        targetedPayload.includedAirlines = [targetCode];
      }
      if (flight.flightNumber) {
        const cleanedNum = cleanFlightNumber(flight.flightNumber, targetCode || undefined);
        if (cleanedNum) {
          targetedPayload.flightNumber = cleanedNum;
        }
      }
    }

    if (isRoundTrip) {
      const trackedReturnLegs = parseFlightLegs(flight.returnLegs);
      if (trackedReturnLegs.length >= 2) {
        targetedPayload.returnLegs = toScraperLegInputs(trackedReturnLegs);
        const retCarriers = getLegUniqueCarriers(trackedReturnLegs);
        const merged = Array.from(
          new Set([...(targetedPayload.includedAirlines || []), ...retCarriers])
        );
        if (merged.length > 0) targetedPayload.includedAirlines = merged;
      } else {
        const retCode = flight.returnAirline
          ? normalizeAirlineCode(flight.returnAirline, flight.returnFlightNumber || undefined)
          : '';
        if (retCode && retCode !== 'UN') {
          targetedPayload.returnAirline = retCode;
          const merged = Array.from(
            new Set([...(targetedPayload.includedAirlines || []), retCode])
          );
          targetedPayload.includedAirlines = merged;
        }
        if (flight.returnFlightNumber) {
          const cleanedRetNum = cleanFlightNumber(flight.returnFlightNumber, retCode || undefined);
          if (cleanedRetNum) {
            targetedPayload.returnFlightNumber = cleanedRetNum;
          }
        }
      }
    }

    console.log(
      `[OpenFareScraper] Tracked flight not in broad route page (${parsedItineraries.length} results); running targeted carrier/leg lookup before failover.`
    );

    try {
      const targetedRes = await pinnedFetch(`${normalizedBaseUrl}/api/v1/scrape`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(targetedPayload),
        timeoutMs: scrapeTimeoutMs,
      });

      if (targetedRes.ok) {
        const targetedBody = (await targetedRes.json().catch(() => null)) as ScraperQueryResponse | null;
        const targetedRaw = Array.isArray(targetedBody?.itineraries) ? targetedBody.itineraries : [];
        if (targetedBody?.status === 'Success' && targetedRaw.length > 0) {
          const targetedParsed = mapScraperItinerariesToRouteItineraries(
            targetedRaw,
            flight.departureDate,
            targetedBody.meta?.provider
          );
          const mergedMatch = matchAndFilterItineraries(
            flight,
            [...targetedParsed, ...parsedItineraries],
            {
              providerLabel: 'OpenFareScraper',
              rawItineraryCount: targetedParsed.length + parsedItineraries.length,
            }
          );
          if (mergedMatch.status === 'Success') {
            matched = mergedMatch;
            effectiveDegradedRaw = targetedBody.meta?.degradedFilters ?? effectiveDegradedRaw;
            effectiveScraperEngine =
              normalizeScraperEngine(targetedBody.meta?.provider) ?? effectiveScraperEngine;
            if (typeof targetedBody.meta?.failbackUsed === 'boolean') {
              effectiveFailbackUsed = targetedBody.meta.failbackUsed;
            }
            if (Array.isArray(targetedBody.meta?.failbackReasons)) {
              effectiveFailbackReasons = targetedBody.meta.failbackReasons.filter(
                (reason): reason is string => typeof reason === 'string' && reason.trim().length > 0
              );
            }
          }
        }
      }
    } catch (targetedErr: any) {
      console.warn(
        `[OpenFareScraper] Targeted carrier/leg follow-up failed: ${redactScraperSecrets(
          targetedErr?.message || String(targetedErr)
        )}`
      );
    }
  }

  let degradedFilters = normalizeDegradedFilters(effectiveDegradedRaw);
  const proxySucceeded =
    baggage.standardFareEstimated && !degradedFilters.includes('checked_bags');
  if (proxySucceeded) {
    degradedFilters = degradedFilters.filter((f) => f !== 'exclude_basic_economy');
  }
  return {
    ...matched,
    ...(effectiveScraperEngine ? { scraperEngine: effectiveScraperEngine } : {}),
    ...(effectiveFailbackUsed ? { failbackUsed: true } : {}),
    ...(effectiveFailbackReasons.length > 0 ? { failbackReasons: effectiveFailbackReasons } : {}),
    ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
    ...(searchWarnings.length > 0 ? { searchWarnings } : {}),
    ...(proxySucceeded ? { standardFareEstimated: true } : {}),
    ...(listComplete ? { scheduleList: parsedItineraries } : {}),
  };
};