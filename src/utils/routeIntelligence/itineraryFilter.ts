import { RouteItinerary } from '@/types';
import { normalizeScheduleTime } from '@/utils/scheduleTime';
import { getItineraryStopCount } from './stopFilter';

export interface SearchPreferenceOptions {
  earliestDeparture?: string | null;
  latestDeparture?: string | null;
  noRedeye?: number | boolean | null;
  maxStops?: number | null;
  maxLayoverMinutes?: number | null;
  excludedConnectingAirports?: string | null;
  maxTotalDurationMinutes?: number | null;
}

export function parseDurationMinutes(durationStr?: string | null): number | null {
  if (!durationStr) return null;
  const str = String(durationStr).trim().toLowerCase();
  if (!str) return null;

  const hMatch = str.match(/(\d+)\s*h/);
  const mMatch = str.match(/(\d+)\s*m/);

  let total = 0;
  let found = false;
  if (hMatch) {
    total += parseInt(hMatch[1], 10) * 60;
    found = true;
  }
  if (mMatch) {
    total += parseInt(mMatch[1], 10);
    found = true;
  }

  if (found) return total;
  const num = parseInt(str, 10);
  return !isNaN(num) && num > 0 ? num : null;
}

export function parseTimeMinutes(timeStr?: string | null): number | null {
  const normalized = normalizeScheduleTime(timeStr);
  if (!normalized) return null;

  const [hStr, mStr] = normalized.split(':');
  const hours = parseInt(hStr, 10);
  const minutes = parseInt(mStr, 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;

  return hours * 60 + minutes;
}

export function isRedeyeFlight(
  departureTime?: string | null,
  arrivalTime?: string | null
): boolean {
  const depMins = parseTimeMinutes(departureTime);
  const arrMins = parseTimeMinutes(arrivalTime);

  if (depMins === null) return false;

  // Departs overnight between 21:00 (9:00 PM) and 05:00 (5:00 AM)
  if (depMins >= 21 * 60 || depMins < 5 * 60) {
    return true;
  }

  // Departs late evening (>= 20:00) and arrives early morning next day (arrival clock time < departure clock time)
  if (depMins >= 20 * 60 && arrMins !== null && arrMins < depMins) {
    return true;
  }

  return false;
}

/**
 * Applies stops, layover, hub, and redeye rules to both directions of a round trip.
 * The departure window and total duration apply to the outbound slice only. Missing slice
 * data never excludes an itinerary.
 */
export function filterItinerariesBySearchPreferences(
  itineraries: RouteItinerary[],
  preferences: SearchPreferenceOptions
): RouteItinerary[] {
  const {
    earliestDeparture,
    latestDeparture,
    noRedeye,
    maxStops,
    maxLayoverMinutes,
    excludedConnectingAirports,
    maxTotalDurationMinutes,
  } = preferences;

  const earliestMins = earliestDeparture ? parseTimeMinutes(earliestDeparture) : null;
  const latestMins = latestDeparture ? parseTimeMinutes(latestDeparture) : null;
  const shouldFilterRedeye = noRedeye === 1 || noRedeye === true;
  const hasStopsFilter = maxStops !== undefined && maxStops !== null;
  const hasLayoverFilter = maxLayoverMinutes !== undefined && maxLayoverMinutes !== null && maxLayoverMinutes > 0;
  const hasDurationFilter = maxTotalDurationMinutes !== undefined && maxTotalDurationMinutes !== null && maxTotalDurationMinutes > 0;

  const excludedConns = excludedConnectingAirports
    ? excludedConnectingAirports.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
    : [];

  if (
    earliestMins === null &&
    latestMins === null &&
    !shouldFilterRedeye &&
    !hasStopsFilter &&
    !hasLayoverFilter &&
    !hasDurationFilter &&
    excludedConns.length === 0
  ) {
    return itineraries;
  }

  return itineraries.filter(it => {
    // 1. Max stops filter
    if (hasStopsFilter && getItineraryStopCount(it) > (maxStops as number)) {
      return false;
    }

    // 2. Excluded connecting airports
    if (excludedConns.length > 0) {
      const hubs = [...(it.layoverAirports || []), ...(it.returnLayoverAirports || [])];
      if (hubs.some(code => excludedConns.includes(code.toUpperCase()))) {
        return false;
      }
    }

    // 3. Max layover duration filter
    if (hasLayoverFilter) {
      const longestLayover = Math.max(it.maxLayoverMinutes ?? 0, it.returnMaxLayoverMinutes ?? 0);
      if (longestLayover > (maxLayoverMinutes as number)) {
        return false;
      }
    }

    // 4. Max total trip duration filter
    if (hasDurationFilter) {
      const durationMins = it.durationMinutes !== undefined && it.durationMinutes !== null
        ? it.durationMinutes
        : parseDurationMinutes(it.duration);
      if (durationMins !== null && durationMins > (maxTotalDurationMinutes as number)) {
        return false;
      }
    }

    // 5. Return-slice redeye check (outbound redeyes are checked below)
    if (shouldFilterRedeye && isRedeyeFlight(it.returnDepartureTime, it.returnArrivalTime)) {
      return false;
    }

    // 6. Outbound departure time window and redeye checks
    const depMins = parseTimeMinutes(it.departureTime);

    // If departure time is absent from raw itinerary, keep it to prevent accidental false exclusions
    if (depMins === null) {
      return true;
    }

    if (earliestMins !== null && depMins < earliestMins) {
      return false;
    }

    if (latestMins !== null && depMins > latestMins) {
      return false;
    }

    if (shouldFilterRedeye && isRedeyeFlight(it.departureTime, it.arrivalTime)) {
      return false;
    }

    return true;
  });
}