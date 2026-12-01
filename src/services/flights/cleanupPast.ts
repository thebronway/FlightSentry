import { flightDb } from '@/db/flights';
import { settingsDb } from '@/db/settings';
import { expireOldFlights } from '@/services/scheduler';
import { getTodayDateString, subtractDaysFromDateString } from '@/utils/date';
import { FlightServiceError } from './errors';

export interface PastFlightsSummary {
  totalPastCount: number;
  eligibleCount: number;
  cutoffDate: string | null;
}

export interface CleanupPastResult {
  deletedCount: number;
  remainingPastCount: number;
  cutoffDate: string | null;
}

export function getPastFlightsSummary(retentionDays?: number | null): PastFlightsSummary {
  const settings = settingsDb.get();

  let cutoffDate: string | null = null;
  if (retentionDays !== undefined && retentionDays !== null) {
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      throw new FlightServiceError(
        400,
        'bad_request',
        'retentionDays must be an integer between 1 and 3650'
      );
    }
    const todayStr = getTodayDateString(settings.timezone);
    cutoffDate = subtractDaysFromDateString(todayStr, retentionDays);
  }

  const totalPastCount = flightDb.countPastFlights(null);
  const eligibleCount = cutoffDate ? flightDb.countPastFlights(cutoffDate) : totalPastCount;

  return {
    totalPastCount,
    eligibleCount,
    cutoffDate,
  };
}

export function cleanupPastFlights(
  input: { scope: 'all' } | { scope: 'retention'; retentionDays: number }
): CleanupPastResult {
  const settings = settingsDb.get();
  expireOldFlights(settings.timezone);

  let cutoffDate: string | null = null;
  if (input.scope === 'retention') {
    const todayStr = getTodayDateString(settings.timezone);
    cutoffDate = subtractDaysFromDateString(todayStr, input.retentionDays);
  }

  const deletedCount = flightDb.purgePastFlights(cutoffDate);
  const remainingPastCount = flightDb.countPastFlights(null);

  return {
    deletedCount,
    remainingPastCount,
    cutoffDate,
  };
}