import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { DataSourceResult } from '@/services/providers/datasource';
import { evaluatePrice } from '@/services/evaluator';
import { calculateNextCheck } from '@/utils/queue';
import { Flight, Settings } from '@/types';

export interface FinalizeFlightCheckResult {
  rateLimitedCircuitBreaker: boolean;
  pauseUntil?: string;
  nextCheckAt: string | null;
}

export async function finalizeFlightCheck(
  flight: Flight,
  settings: Settings,
  result: DataSourceResult
): Promise<FinalizeFlightCheckResult> {
  if (result.status === 'RateLimited' && result.sourceUsed !== 'openfarescraper') {
    const pauseHours = Math.random() * (8 - 4) + 4;
    const pauseUntil = new Date(Date.now() + pauseHours * 3600000).toISOString();
    settingsDb.update({ circuitBreakerUntil: pauseUntil });
    return {
      rateLimitedCircuitBreaker: true,
      pauseUntil,
      nextCheckAt: null,
    };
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

  const freshFlight = flightDb.getById(flight.id);
  if (!freshFlight) {
    return {
      rateLimitedCircuitBreaker: false,
      nextCheckAt: null,
    };
  }

  const nextCheckAt =
    freshFlight.isPaused === 1 ||
    freshFlight.isManual === 1 ||
    freshFlight.status === 'Past'
      ? null
      : calculateNextCheck(freshFlight, settings);

  flightDb.updateNextCheckAt(flight.id, nextCheckAt);

  return {
    rateLimitedCircuitBreaker: false,
    nextCheckAt,
  };
}