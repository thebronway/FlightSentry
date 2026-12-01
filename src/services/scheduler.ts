import crypto from 'crypto';
import { flightDb } from '../db/flights';
import { settingsDb } from '../db/settings';
import { historyDb } from '../db/history';
import { executeSearchStrategy } from './providers/datasource';
import { evaluatePrice } from './evaluator';
import { checkAndResetQuota, canMakeApiCall } from './quota';
import { getTodayDateString, isFlightExpired, subtractDaysFromDateString } from '../utils/date';
import { calculateNextCheck } from '../utils/queue';
import { isPointsCurrency } from '../utils/format';

export const expireOldFlights = (timezone: string): void => {
  const flights = flightDb.getAll().filter(f => f.status !== 'Past');
  for (const flight of flights) {
    if (isFlightExpired(flight.departureDate, timezone)) {
      console.log(`Flight ${flight.id} departed (${flight.departureDate}). Marking as Past.`);
      flightDb.updateStatus(flight.id, 'Past');
    }
  }

  const settings = settingsDb.get();
  const retentionDays = settings?.pastFlightRetentionDays;
  if (typeof retentionDays === 'number' && retentionDays > 0) {
    const todayStr = getTodayDateString(timezone);
    const cutoffDate = subtractDaysFromDateString(todayStr, retentionDays);
    const purgedCount = flightDb.purgePastFlights(cutoffDate);
    if (purgedCount > 0) {
      console.log(
        `Purged ${purgedCount} archived Past flight(s) older than ${retentionDays} days (before ${cutoffDate}).`
      );
    }
  }
};

export const processNextFlight = async (): Promise<boolean> => {
  let settings = settingsDb.get();
  settings = checkAndResetQuota(settings);
  
  if (!canMakeApiCall(settings)) {
    console.log("Queue paused: Global pause active or monthly quota exceeded.");
    return false;
  }

  if (settings.circuitBreakerUntil && new Date(settings.circuitBreakerUntil) > new Date()) {
    console.log(`Queue paused: Circuit breaker active until ${settings.circuitBreakerUntil}`);
    return false;
  }

  expireOldFlights(settings.timezone);

  const leaseOwner = `worker:${process.pid}:${crypto.randomUUID()}`;
  const flight = flightDb.claimNextDueFlight(leaseOwner);
  if (!flight) return false; // No jobs due

  try {
    if (flight.isManual === 1 || isPointsCurrency(flight.currency)) {
      flightDb.update(flight.id, { isManual: 1, status: 'Paused' });
      flightDb.updateNextCheckAt(flight.id, new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString());
      return false;
    }

    console.log(`Processing Flight ${flight.id}...`);

    const result = await executeSearchStrategy(flight, settings);

    if (result.status === 'RateLimited' && result.sourceUsed !== 'openfarescraper') {
      // Trigger Circuit Breaker: 4 to 8 hours random pause
      const pauseHours = Math.random() * (8 - 4) + 4;
      const pauseUntil = new Date(Date.now() + pauseHours * 3600000).toISOString();
      settingsDb.update({ circuitBreakerUntil: pauseUntil });
      console.error(`Circuit breaker triggered! Pausing all scraping until ${pauseUntil}`);
      return false;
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

    // Calculate and save the next check time
    const nextCheck = calculateNextCheck(flight, settings);
    flightDb.updateNextCheckAt(flight.id, nextCheck);

    return true; // Successfully processed a job
  } finally {
    flightDb.releaseCheckLease(flight.id, leaseOwner);
  }
};