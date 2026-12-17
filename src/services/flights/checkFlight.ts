import crypto from 'crypto';
import { flightDb } from '@/db/flights';
import { settingsDb } from '@/db/settings';
import { executeSearchStrategy } from '@/services/providers/datasource';
import { checkAndResetQuota, canMakeApiCall } from '@/services/quota';
import { isPointsCurrency } from '@/utils/format';
import { getTodayDateString } from '@/utils/date';
import { getFlexWindowEndDate, normalizeDepartureFlexDays } from '@/utils/flexDates';
import { CheckResultStatus, DegradedFilterType, Flight, ScraperEngine } from '@/types';
import { FlightServiceError } from './errors';
import { finalizeFlightCheck } from './finalizeFlightCheck';

export interface CheckFlightResult {
  success: boolean;
  status: CheckResultStatus;
  price: number | null;
  previousPrice: number;
  providerUsed: string | null;
  scraperEngine: ScraperEngine | null;
  nextCheckAt: string | null;
  degradedFilters: DegradedFilterType[];
  standardFareEstimated: boolean;
  flight: Flight;
}

export async function runLiveFlightCheck(
  id: number,
  leasePrefix: 'web' | 'api-v1',
  options?: { searchToken?: string | null }
): Promise<CheckFlightResult> {
  const flight = flightDb.getById(id);
  if (!flight) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  if (flight.isManual === 1 || isPointsCurrency(flight.currency)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Automated price checks are disabled for Manual and Points flights. Use manual price entry instead.'
    );
  }

  let settings = settingsDb.get();
  const todayStr = getTodayDateString(settings.timezone);
  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });
  const effectiveEndDate =
    flight.tripType === 'round_trip' && flight.returnDate
      ? flight.returnDate
      : flexDays > 0
      ? getFlexWindowEndDate(flight.departureDate, flexDays, flight.departureFlexDirection)
      : flight.departureDate;
  if (flight.status === 'Past' || effectiveEndDate < todayStr) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Live price checks are disabled for past flights.'
    );
  }

  settings = checkAndResetQuota(settings);

  if (!canMakeApiCall(settings)) {
    throw new FlightServiceError(
      429,
      'quota_exceeded_or_paused',
      'Monthly API quota exceeded, no providers are enabled, or Global Pause is active.'
    );
  }

  if (settings.circuitBreakerUntil && new Date(settings.circuitBreakerUntil) > new Date()) {
    throw new FlightServiceError(
      429,
      'circuit_breaker_active',
      `Circuit breaker active until ${settings.circuitBreakerUntil}.`
    );
  }

  const leaseOwner = `${leasePrefix}:${process.pid}:${crypto.randomUUID()}`;
  if (!flightDb.acquireCheckLease(flight.id, leaseOwner)) {
    throw new FlightServiceError(
      409,
      'check_in_progress',
      'A price check for this flight is already in progress.'
    );
  }

  try {
    const previousPrice = flight.currentPrice;
    const result = await executeSearchStrategy(flight, settings, {
      searchToken: options?.searchToken,
    });
    const finalized = await finalizeFlightCheck(flight, settings, result);

    if (finalized.rateLimitedCircuitBreaker) {
      throw new FlightServiceError(
        429,
        'provider_rate_limited',
        'Upstream provider rate limit hit. Circuit breaker triggered.'
      );
    }

    return {
      success: result.status === 'Success',
      status: result.status,
      price: result.status === 'Success' ? result.price : null,
      previousPrice,
      providerUsed: result.sourceUsed || null,
      scraperEngine: finalized.scraperEngine,
      nextCheckAt: finalized.nextCheckAt,
      degradedFilters: finalized.degradedFilters,
      standardFareEstimated: finalized.standardFareEstimated,
      flight: flightDb.getById(flight.id)!,
    };
  } finally {
    flightDb.releaseCheckLease(flight.id, leaseOwner);
  }
}