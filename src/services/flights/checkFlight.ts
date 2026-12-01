import crypto from 'crypto';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { executeSearchStrategy } from '@/services/providers/datasource';
import { evaluatePrice } from '@/services/evaluator';
import { checkAndResetQuota, canMakeApiCall } from '@/services/quota';
import { calculateNextCheck } from '@/utils/queue';
import { isPointsCurrency } from '@/utils/format';
import { getTodayDateString } from '@/utils/date';
import { CheckResultStatus, Flight } from '@/types';
import { FlightServiceError } from './errors';

export interface CheckFlightResult {
  success: boolean;
  status: CheckResultStatus;
  price: number | null;
  previousPrice: number;
  providerUsed: string | null;
  nextCheckAt: string;
  flight: Flight;
}

export async function runLiveFlightCheck(
  id: number,
  leasePrefix: 'web' | 'api-v1'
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
  if (flight.status === 'Past' || flight.departureDate < todayStr) {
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
    const result = await executeSearchStrategy(flight, settings);

    if (result.status === 'RateLimited' && result.sourceUsed !== 'openfarescraper') {
      const pauseHours = Math.random() * (8 - 4) + 4;
      const pauseUntil = new Date(Date.now() + pauseHours * 3600000).toISOString();
      settingsDb.update({ circuitBreakerUntil: pauseUntil });
      throw new FlightServiceError(
        429,
        'provider_rate_limited',
        'Upstream provider rate limit hit. Circuit breaker triggered.'
      );
    }

    const shouldIncrementUsage =
      result.status !== 'Error' &&
      result.status !== 'Paused' &&
      !(result.sourceUsed === 'openfarescraper' && result.status === 'RateLimited') &&
      Boolean(result.sourceUsed);

    if (shouldIncrementUsage && result.sourceUsed) {
      settingsDb.incrementApiUsage(result.sourceUsed);
    }

    if (result.status === 'Success' && result.price !== null) {
      if (result.matchedDepartureTime || result.matchedArrivalTime) {
        flightDb.updateScheduleTimes(
          flight.id,
          result.matchedDepartureTime,
          result.matchedArrivalTime,
          result.matchedArrivalDayOffset
        );
      }
      await evaluatePrice(flight, result.price, settings, {
        airline: result.leadingAirline,
        flightNumber: result.leadingFlightNumber,
        metadata: result.itineraries ? JSON.stringify(result.itineraries) : null,
        sourceUsed: result.sourceUsed,
        itineraries: result.itineraries,
      });
    } else {
      historyDb.insert(flight.id, flight.currentPrice, result.status, {
        airline: result.leadingAirline || flight.airline,
        flightNumber: result.leadingFlightNumber || flight.flightNumber,
        metadata: result.itineraries ? JSON.stringify(result.itineraries) : null,
        sourceUsed: result.sourceUsed,
      });
    }

    const nextCheckAt = calculateNextCheck(flight, settings);
    flightDb.updateNextCheckAt(flight.id, nextCheckAt);

    return {
      success: result.status === 'Success',
      status: result.status,
      price: result.status === 'Success' ? result.price : null,
      previousPrice,
      providerUsed: result.sourceUsed || null,
      nextCheckAt,
      flight: flightDb.getById(flight.id)!,
    };
  } finally {
    flightDb.releaseCheckLease(flight.id, leaseOwner);
  }
}