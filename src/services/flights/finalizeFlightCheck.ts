import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { DataSourceResult } from '@/services/providers/datasource';
import { evaluatePrice } from '@/services/evaluator';
import { calculateNextCheck } from '@/utils/queue';
import { normalizeDegradedFilters, serializeDegradedFilters } from '@/utils/degradedFilters';
import { serializeSearchWarnings } from '@/utils/searchWarnings';
import { normalizeScraperEngine } from '@/utils/scraperEngine';
import { DegradedFilterType, Flight, ScraperEngine, Settings } from '@/types';
import { resolveBaselineDegradedFilters } from './baselineFilters';
import { recordCheckSource } from '@/services/sourceAlerts';
import { applyScheduleTracking } from '@/services/scheduleChanges';

export interface FinalizeFlightCheckResult {
  rateLimitedCircuitBreaker: boolean;
  pauseUntil?: string;
  nextCheckAt: string | null;
  degradedFilters: DegradedFilterType[];
  standardFareEstimated: boolean;
  scraperEngine: ScraperEngine | null;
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
      degradedFilters: [],
      standardFareEstimated: false,
      scraperEngine: null,
    };
  }

  ({ flight, result } = await applyScheduleTracking(flight, result, settings));

  const degradedFilters = normalizeDegradedFilters(result.degradedFilters);
  const standardFareEstimated = Boolean(result.standardFareEstimated);
  const scraperEngine = normalizeScraperEngine(result.scraperEngine);

  const shouldIncrementUsage =
    result.status !== 'Error' &&
    result.status !== 'Paused' &&
    !(result.sourceUsed === 'openfarescraper' && result.status === 'RateLimited') &&
    Boolean(result.sourceUsed);

  if (shouldIncrementUsage && result.sourceUsed) {
    settingsDb.incrementApiUsage(result.sourceUsed, result.creditsUsed ?? 1);
  }

  try {
    await recordCheckSource(result);
  } catch (err: any) {
    console.error(`[SourceAlerts] Could not record the source of a check: ${err?.message || err}`);
  }

  if (result.status === 'Success' && result.price !== null) {
    if (
      result.matchedDepartureTime ||
      result.matchedArrivalTime ||
      result.matchedReturnDepartureTime ||
      result.matchedReturnArrivalTime
    ) {
      flightDb.updateScheduleTimes(
        flight.id,
        result.matchedDepartureTime,
        result.matchedArrivalTime,
        result.matchedArrivalDayOffset,
        {
          returnDepartureTime: result.matchedReturnDepartureTime,
          returnArrivalTime: result.matchedReturnArrivalTime,
          returnArrivalDayOffset: result.matchedReturnArrivalDayOffset,
        }
      );
    }
    await evaluatePrice(flight, result.price, settings, {
      airline: result.leadingAirline,
      flightNumber: result.leadingFlightNumber,
      metadata: result.itineraries ? JSON.stringify(result.itineraries) : null,
      degradedFilters,
      searchWarnings: result.searchWarnings,
      baselineDegradedFilters:
        degradedFilters.length > 0 ? resolveBaselineDegradedFilters(flight) : [],
      standardFareEstimated,
      sourceUsed: result.sourceUsed,
      scraperEngine,
      itineraries: result.itineraries,
    });
  } else {
    historyDb.insert(flight.id, flight.currentPrice, result.status, {
      airline: result.leadingAirline || flight.airline,
      flightNumber: result.leadingFlightNumber || flight.flightNumber,
      metadata: result.itineraries ? JSON.stringify(result.itineraries) : null,
      degradedFilters: serializeDegradedFilters(degradedFilters),
      searchWarnings: serializeSearchWarnings(result.searchWarnings),
      standardFareEstimated: standardFareEstimated ? 1 : 0,
      sourceUsed: result.sourceUsed,
      scraperEngine,
    });
  }

  const freshFlight = flightDb.getById(flight.id);
  if (!freshFlight) {
    return {
      rateLimitedCircuitBreaker: false,
      nextCheckAt: null,
      degradedFilters,
      standardFareEstimated,
      scraperEngine,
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
    degradedFilters,
    standardFareEstimated,
    scraperEngine,
  };
}