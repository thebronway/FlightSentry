import type { RouteItinerary } from '@/types';
import { getItineraryStopCount } from '@/utils/routeIntelligence/stopFilter';
import { getVisibleLatestItineraries } from '@/utils/visibleItineraries';
import { buildCandidateKey, buildPairedFlightFields, getUntrackableTripReason, PairedFlightFields } from './convertFlightDetails';

export interface ConvertCandidateFlight extends PairedFlightFields {
  key: string;
  airline: string;
  flightNumber?: string;
  price: number;
  /** The most stops in either direction */
  stops: number;
  itinerary: RouteItinerary;
  /** Why this trip is listed but cannot be picked */
  blockedReason: string | null;
}

/** Every flight from the latest check that can be offered in the convert window, cheapest first. */
export function parseMonitoredCandidates(
  latestMetadata?: string | null,
  ignoredItineraries?: string | null,
  maxStops?: number | null
): ConvertCandidateFlight[] {
  if (!latestMetadata) return [];
  try {
    const byKey = new Map<string, ConvertCandidateFlight>();

    for (const itinerary of getVisibleLatestItineraries({ latestMetadata, ignoredItineraries, maxStops })) {
      const code = (itinerary.airline || '').trim().toUpperCase();
      const price = typeof itinerary.price === 'number' ? itinerary.price : 0;
      if (!code || price <= 0) continue;

      const pairedFields = buildPairedFlightFields(itinerary);
      const airline = pairedFields.legs?.[0].airline ?? code;
      const flightNumber = pairedFields.legs?.[0].flightNumber ?? ((itinerary.flightNumber || '').trim() || undefined);
      const blockedReason = getUntrackableTripReason(itinerary);
      const baseKey = buildCandidateKey({ ...pairedFields, airline, flightNumber });
      // Trips that cannot be tracked have no usable legs, so their raw flights tell them apart
      const key = blockedReason
        ? `${baseKey}!${[...(itinerary.legs ?? []), ...(itinerary.returnLegs ?? [])].map((l) => `${l.airline}${l.flightNumber}`).join('+')}`
        : baseKey;

      const existing = byKey.get(key);
      if (existing && existing.price <= price) continue;
      byKey.set(key, {
        ...pairedFields,
        key,
        airline,
        flightNumber,
        price,
        stops: getItineraryStopCount(itinerary),
        itinerary,
        blockedReason,
      });
    }

    return Array.from(byKey.values()).sort((a, b) => a.price - b.price);
  } catch {
    return [];
  }
}
