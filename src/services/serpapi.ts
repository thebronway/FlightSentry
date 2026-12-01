import { Flight, RouteItinerary, RouteSegment, AdapterExecutionOptions } from '../types';
import { DataSourceResult } from './datasource';
import { normalizeAirlineCode, getAirlineName, cleanFlightNumber, expandAlliancesToAirlines } from '../utils/airline';
import { resolveToApiAirportCodes } from '../utils/coLocations';
import { parseFlightLegs, getLegUniqueCarriers } from '../utils/flightLegs';
import { redactProviderSecrets } from './providers/secretRedaction';
import { matchAndFilterItineraries } from './providers/itineraryMatcher';

interface SerpApiAirportPoint {
  id?: string;
  code?: string;
  time?: string;
}

interface SerpApiFlightLeg {
  airline?: string;
  flight_number?: string | number;
  departure_airport?: SerpApiAirportPoint;
  arrival_airport?: SerpApiAirportPoint;
  duration?: number;
}

interface SerpApiLayover {
  duration?: number | string;
}

interface SerpApiFlightOption {
  price?: number | string;
  total_duration?: number;
  flights?: SerpApiFlightLeg[];
  layovers?: SerpApiLayover[];
}

interface SerpApiResponse {
  best_flights?: SerpApiFlightOption[];
  other_flights?: SerpApiFlightOption[];
  error?: string;
}

export const checkFlightPrice = async (
  flight: Flight,
  apiKey: string,
  currency: string = 'USD',
  options?: AdapterExecutionOptions
): Promise<DataSourceResult> => {
  if (!apiKey) {
    console.error("SerpApi key is missing or not configured.");
    return { price: null, status: 'Error' };
  }

  if (!flight.origin || !flight.destination) {
    console.error(`SerpApi validation failed: Origin and Destination are required. (Flight ID: ${flight.id})`);
    return { price: null, status: 'Error' };
  }

  try {
    const departureId = resolveToApiAirportCodes(flight.origin);
    const arrivalId = resolveToApiAirportCodes(flight.destination);

    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.append('engine', 'google_flights');
    url.searchParams.append('departure_id', departureId);
    url.searchParams.append('arrival_id', arrivalId);
    url.searchParams.append('outbound_date', flight.departureDate);
    url.searchParams.append('type', '2'); // 2 = One-way in SerpAPI
    url.searchParams.append('currency', currency || 'USD');
    url.searchParams.append('hl', 'en');
    url.searchParams.append('show_hidden', 'true');
    url.searchParams.append('api_key', apiKey);

    const serpCabinMap: Record<string, string> = {
      economy: '1',
      premium_economy: '2',
      business: '3',
      first: '4',
    };
    const resolvedCabin = serpCabinMap[flight.cabinClass || 'economy'] || '1';
    url.searchParams.append('travel_class', resolvedCabin);

    if (flight.fareTier === 'Standard' && resolvedCabin === '1') {
      url.searchParams.append('exclude_basic', 'true');
    }

    if (flight.searchMode === 'Route') {
      if (flight.maxStops !== undefined && flight.maxStops !== null && flight.maxStops > 0) {
        // SerpAPI stops: 2 = 1 stop or fewer, 3 = 2 stops or fewer (omit for nonstop so all itineraries are captured)
        const serpStopsMap: Record<number, string> = { 1: '2', 2: '3' };
        if (serpStopsMap[flight.maxStops]) {
          url.searchParams.append('stops', serpStopsMap[flight.maxStops]);
        }
      }

      const includeSet = new Set<string>([
        ...expandAlliancesToAirlines(flight.includedAirlines),
        ...expandAlliancesToAirlines(flight.includedAlliances),
      ]);
      if (flight.airline && flight.airline.toUpperCase() !== 'ALL') {
        const normalizedTarget = normalizeAirlineCode(flight.airline);
        if (normalizedTarget && normalizedTarget !== 'UN') {
          includeSet.add(normalizedTarget);
        }
      }

      const excludeSet = new Set<string>([
        ...expandAlliancesToAirlines(flight.excludedAirlines),
        ...expandAlliancesToAirlines(flight.excludedAlliances),
      ]);

      // SerpAPI prohibits combining include_airlines and exclude_airlines
      if (includeSet.size > 0) {
        url.searchParams.append('include_airlines', Array.from(includeSet).join(','));
      } else if (excludeSet.size > 0) {
        url.searchParams.append('exclude_airlines', Array.from(excludeSet).join(','));
      }

      if (flight.excludedConnectingAirports) {
        url.searchParams.append('exclude_conns', flight.excludedConnectingAirports.replace(/\s+/g, ''));
      }
      if (flight.maxTotalDurationMinutes) {
        url.searchParams.append('max_duration', String(flight.maxTotalDurationMinutes));
      }
    } else if (flight.searchMode === 'FlightNumber' && flight.monitorRouteAlternatives !== 1) {
      const trackedLegs = parseFlightLegs(flight.legs);
      if (trackedLegs.length >= 2) {
        const legCarriers = getLegUniqueCarriers(trackedLegs);
        if (legCarriers.length > 0) {
          url.searchParams.append('include_airlines', legCarriers.join(','));
        }
      } else if (flight.airline) {
        const normalizedTarget = normalizeAirlineCode(flight.airline, flight.flightNumber || undefined);
        if (normalizedTarget && normalizedTarget !== 'UN') {
          url.searchParams.append('include_airlines', normalizedTarget);
        }
      }
    }

    console.log(`[SerpAPI] Querying ${flight.origin} -> ${flight.destination} on ${flight.departureDate}`);
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(25_000),
    });

    if (response.status === 429) {
      console.warn("[SerpAPI] Rate limit (HTTP 429)");
      return { price: null, status: 'RateLimited', errorMessage: 'SerpAPI rate limit (HTTP 429)' };
    }

    if (!response.ok) {
      const errorText = await response.text();
      let parsedMessage = errorText;
      try {
        const json = JSON.parse(errorText);
        options?.onRawPayload?.(json);
        parsedMessage = json.error || json.message || errorText;
      } catch {}
      const safeMessage = redactProviderSecrets(String(parsedMessage), [apiKey]);
      console.error(`[SerpAPI] HTTP ${response.status} ${response.statusText}: ${safeMessage}`);
      return { price: null, status: 'Error', errorMessage: `SerpAPI HTTP ${response.status}: ${safeMessage}` };
    }

    const data = (await response.json()) as SerpApiResponse;
    options?.onRawPayload?.(data);
    const bestFlights = data.best_flights || [];
    const otherFlights = data.other_flights || [];
    const allFlights = [...bestFlights, ...otherFlights];

    console.log(`[SerpAPI] Returned ${allFlights.length} itineraries (${bestFlights.length} best, ${otherFlights.length} other)`);

    if (allFlights.length === 0) {
      if (data.error) {
        const errStr = String(data.error);
        if (errStr.toLowerCase().includes("hasn't returned any results") || errStr.toLowerCase().includes('no results')) {
          return { price: null, status: 'SoldOut', errorMessage: `SerpAPI: ${errStr}` };
        }
        return { price: null, status: 'Error', errorMessage: `SerpAPI error: ${errStr}` };
      }
      return { price: null, status: 'SoldOut', errorMessage: 'SerpAPI returned 0 flight itineraries for this route and date' };
    }

    const extractPrice = (raw: number | string | undefined): number => {
      if (typeof raw === 'number' && !isNaN(raw) && raw > 0) return raw;
      if (typeof raw === 'string') {
        const parsed = parseFloat(raw.replace(/[^0-9.]/g, ''));
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
      return 0;
    };

    // Parse and retain all structured competitor itineraries
    const parsedItineraries: RouteItinerary[] = allFlights
      .filter((f) => extractPrice(f.price) > 0)
      .map((f): RouteItinerary => {
        const firstLeg: SerpApiFlightLeg = f.flights?.[0] || {};
        const lastLeg: SerpApiFlightLeg = f.flights?.[f.flights.length - 1] || firstLeg;
        const rawAirline = firstLeg.airline || '';
        const rawFlightNum = (firstLeg.flight_number || '').toString();
        const code = normalizeAirlineCode(rawAirline, rawFlightNum);
        const flightNum = cleanFlightNumber(rawFlightNum, code);
        const stops = Math.max(0, (f.flights?.length || 1) - 1);

        const rawDep = firstLeg.departure_airport?.id || firstLeg.departure_airport?.code;
        const rawArr = lastLeg.arrival_airport?.id || lastLeg.arrival_airport?.code;
        const legOrigin = typeof rawDep === 'string' && rawDep.trim().length === 3 ? rawDep.trim().toUpperCase() : undefined;
        const legDestination = typeof rawArr === 'string' && rawArr.trim().length === 3 ? rawArr.trim().toUpperCase() : undefined;

        const layoverAirports = (f.flights && f.flights.length > 1)
          ? f.flights.slice(0, -1).map((leg) => (leg.arrival_airport?.id || leg.arrival_airport?.code || '').trim().toUpperCase()).filter((c) => c.length === 3)
          : undefined;

        let maxLayoverMinutes: number | undefined = undefined;
        if (Array.isArray(f.layovers) && f.layovers.length > 0) {
          const durations = f.layovers.map((l) => Number(l.duration)).filter((d) => !isNaN(d) && d > 0);
          if (durations.length > 0) maxLayoverMinutes = Math.max(...durations);
        }

        const mappedLegs: RouteSegment[] | undefined = Array.isArray(f.flights)
          ? f.flights.map((leg) => {
              const segRawNum = (leg.flight_number || '').toString();
              const segCode = normalizeAirlineCode(leg.airline || '', segRawNum);
              return {
                airline: segCode,
                flightNumber: cleanFlightNumber(segRawNum, segCode),
                origin: (leg.departure_airport?.id || leg.departure_airport?.code || '').trim().toUpperCase(),
                destination: (leg.arrival_airport?.id || leg.arrival_airport?.code || '').trim().toUpperCase(),
                departureTime: leg.departure_airport?.time || '',
                arrivalTime: leg.arrival_airport?.time || '',
                durationMinutes: typeof leg.duration === 'number' ? leg.duration : 0,
              };
            })
          : undefined;

        return {
          airline: code,
          airlineName: firstLeg.airline || getAirlineName(code),
          flightNumber: flightNum,
          origin: legOrigin,
          destination: legDestination,
          price: extractPrice(f.price),
          departureTime: firstLeg.departure_airport?.time,
          arrivalTime: lastLeg.arrival_airport?.time,
          duration: f.total_duration ? `${Math.floor(f.total_duration / 60)}h ${f.total_duration % 60}m` : undefined,
          durationMinutes: typeof f.total_duration === 'number' ? f.total_duration : undefined,
          stops,
          isNonstop: stops === 0,
          layoverAirports,
          maxLayoverMinutes,
          legs: mappedLegs,
        };
      });

    return matchAndFilterItineraries(flight, parsedItineraries, {
      providerLabel: 'SerpAPI',
      rawItineraryCount: allFlights.length,
    });
  } catch (error: any) {
    const msg = redactProviderSecrets(error?.message || String(error), [apiKey]);
    console.error("Error fetching from SerpApi:", msg);
    return { price: null, status: 'Error', errorMessage: `SerpAPI exception: ${msg}` };
  }
};