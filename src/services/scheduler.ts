import crypto from 'crypto';
import { flightDb } from '../db/flights';
import { settingsDb } from '../db/settings';
import { executeSearchStrategy } from './providers/datasource';
import { finalizeFlightCheck } from './flights/finalizeFlightCheck';
import { checkAndResetQuota, canMakeApiCall } from './quota';
import { getTodayDateString, isFlightExpired, subtractDaysFromDateString } from '../utils/date';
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
      flightDb.update(flight.id, { isManual: 1, isPaused: 1, nextCheckAt: null });
      return false;
    }

    console.log(`Processing Flight ${flight.id}...`);

    const result = await executeSearchStrategy(flight, settings);
    const finalized = await finalizeFlightCheck(flight, settings, result);

    if (finalized.rateLimitedCircuitBreaker) {
      console.error(`Circuit breaker triggered! Pausing all scraping until ${finalized.pauseUntil}`);
      return false;
    }

    return true; // Successfully processed a job
  } finally {
    flightDb.releaseCheckLease(flight.id, leaseOwner);
  }
};