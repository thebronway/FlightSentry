import { getLayoverAirports } from '@/utils/flightLegs';
import { getVisibleLatestItineraries } from '@/utils/visibleItineraries';
import { buildCandidateKey, buildPairedFlightFields, PairedFlightFields, toTrackedLegs } from './convertFlightDetails';

export interface ConvertCandidateFlight extends PairedFlightFields {
  key: string;
  airline: string;
  flightNumber?: string;
  price: number;
  departureTime?: string;
  stops?: number;
  isNonstop?: boolean;
  layoverAirports?: string[];
}

export function parseMonitoredCandidates(
  latestMetadata?: string | null,
  ignoredItineraries?: string | null,
  maxStops?: number | null
): ConvertCandidateFlight[] {
  if (!latestMetadata) return [];
  try {
    const byKey = new Map<string, ConvertCandidateFlight>();

    for (const rawIt of getVisibleLatestItineraries({ latestMetadata, ignoredItineraries, maxStops })) {
      const code = (rawIt.airline || '').trim().toUpperCase();
      const fNum = (rawIt.flightNumber || '').trim();
      const price = typeof rawIt.price === 'number' ? rawIt.price : 0;
      if (!code || price <= 0) continue;

      const validTrackedLegs = toTrackedLegs(rawIt.legs);
      const pairedFields = buildPairedFlightFields(rawIt);

      const layovers = validTrackedLegs
        ? getLayoverAirports(validTrackedLegs)
        : Array.isArray(rawIt.layoverAirports) && rawIt.layoverAirports.length > 0
        ? rawIt.layoverAirports.map(c => c.trim().toUpperCase()).filter(c => c.length === 3)
        : undefined;

      const stops = validTrackedLegs
        ? validTrackedLegs.length - 1
        : typeof rawIt.stops === 'number'
        ? rawIt.stops
        : 0;

      const airline = validTrackedLegs ? validTrackedLegs[0].airline : code;
      const flightNumber = validTrackedLegs ? validTrackedLegs[0].flightNumber : fNum || undefined;
      const key = buildCandidateKey({ ...pairedFields, airline, flightNumber, legs: validTrackedLegs });

      const candidate: ConvertCandidateFlight = {
        ...pairedFields,
        key,
        airline,
        flightNumber,
        price,
        departureTime: rawIt.departureTime,
        stops,
        isNonstop: stops === 0,
        layoverAirports: layovers,
        legs: validTrackedLegs,
      };

      const existing = byKey.get(key);
      if (!existing || candidate.price < existing.price) {
        byKey.set(key, candidate);
      }
    }

    return Array.from(byKey.values())
      .sort((a, b) => a.price - b.price)
      .slice(0, 3);
  } catch {
    return [];
  }
}
