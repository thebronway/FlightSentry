import type { Flight, Settings } from '../../types';
import type { DataSourceResult } from '../providers/datasource';
import { matchAndFilterItineraries } from '../providers/itineraryMatcher';
import { sendScheduleChangeAlert } from '../notifications';
import { scheduleAlertsDb } from '../../db/scheduleChanges';
import { trackScheduleChanges } from './trackScheduleChanges';

async function notifyAlerts(settings: Settings, flight: Flight, alertIds: number[]): Promise<void> {
  for (const id of alertIds) {
    const alert = scheduleAlertsDb.getById(id);
    if (!alert) continue;
    try {
      await sendScheduleChangeAlert(settings, flight, alert);
    } catch (err: any) {
      console.error(`[ScheduleChanges] Notification failed for alert #${id}: ${err?.message || err}`);
    }
  }
}

/**
 * Tracks schedule changes for a finished check. When a route watch's ignore rules moved to a
 * renumbered flight, the lowest price is worked out again so that flight cannot set it.
 * New alerts are sent to the notification channels. Problems are logged and never fail the check.
 */
export async function applyScheduleTracking(
  flight: Flight,
  result: DataSourceResult,
  settings: Settings
): Promise<{ flight: Flight; result: DataSourceResult }> {
  let outcome;
  try {
    outcome = trackScheduleChanges(flight, result);
  } catch (err: any) {
    console.error(`[ScheduleChanges] Tracking failed for flight #${flight.id}: ${err?.message || err}`);
    return { flight, result };
  }

  await notifyAlerts(settings, outcome.flight, outcome.notifyAlertIds);

  if (
    !outcome.ignoreRulesChanged ||
    flight.searchMode !== 'Route' ||
    result.status !== 'Success' ||
    !result.scheduleList
  ) {
    return { flight: outcome.flight, result };
  }

  const rematched = matchAndFilterItineraries(outcome.flight, result.scheduleList, {
    providerLabel: 'OpenFareScraper',
  });
  return {
    flight: outcome.flight,
    result: {
      ...result,
      price: rematched.price,
      status: rematched.status,
      leadingAirline: rematched.leadingAirline,
      leadingFlightNumber: rematched.leadingFlightNumber,
      errorMessage: rematched.errorMessage ?? result.errorMessage,
    },
  };
}
