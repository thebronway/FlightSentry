import { DataSourceResult } from './datasource';
import { Flight, RouteItinerary, RouteSegment, AdapterExecutionOptions } from '../types';
import { normalizeAirlineCode, getAirlineName, cleanFlightNumber, expandAlliancesToAirlines } from '../utils/airline';
import { resolveToApiAirportCodes } from '../utils/coLocations';
import { parseFlightLegs, getLegUniqueCarriers } from '../utils/flightLegs';
import { redactProviderSecrets } from './providers/secretRedaction';
import { matchAndFilterItineraries } from './providers/itineraryMatcher';

interface SearchApiAirportPoint {
  id?: string;
  code?: string;
  date?: string;
  time?: string;
}

interface SearchApiFlightLeg {
  airline?: string;
  flight_number?: string | number;
  departure_airport?: SearchApiAirportPoint;
  arrival_airport?: SearchApiAirportPoint;
  duration?: number;
}

interface SearchApiLayover {
  duration?: number | string;
}

interface SearchApiFlightOption {
  price?: number | string;
  total_duration?: number;
  flights?: SearchApiFlightLeg[];
  layovers?: SearchApiLayover[];
}

interface SearchApiResponse {
  best_flights?: SearchApiFlightOption[];
  other_flights?: SearchApiFlightOption[];
  error?: string;
}

export const checkSearchApiPrice = async (
  flight: Flight,
  apiKey: string,
  currency: string = 'USD',
  options?: AdapterExecutionOptions
): Promise<DataSourceResult> => {
  try {
    const url = new URL('https://www.searchapi.io/api/v1/search');
    url.searchParams.append('engine', 'google_flights');
    if (!flight.origin || !flight.destination) {
      console.error(`SearchApi.io validation failed: Origin and Destination are required. (Flight ID: ${flight.id})`);
      return { price: null, status: 'Error' };
    }

    const departureId = resolveToApiAirportCodes(flight.origin);
    const arrivalId = resolveToApiAirportCodes(flight.destination);

    url.searchParams.append('departure_id', departureId);
    url.searchParams.append('arrival_id', arrivalId);
    url.searchParams.append('outbound_date', flight.departureDate);
    url.searchParams.append('flight_type', 'one_way'); // SearchApi.io documented parameter
    url.searchParams.append('currency', currency || 'USD');
    url.searchParams.append('hl', 'en');
    url.searchParams.append('api_key', apiKey);

    const searchApiCabinMap: Record<string, string> = {
      economy: 'economy',
      premium_economy: 'premium_economy',
      business: 'business',
      first: 'first_class',
    };
    const resolvedCabin = searchApiCabinMap[flight.cabinClass || 'economy'] || 'economy';
    url.searchParams.append('travel_class', resolvedCabin);
    url.searchParams.append('show_hidden', 'true');

    // SearchApi.io only supports exclude_basic_economy when travel_class is economy
    if (flight.fareTier === 'Standard' && resolvedCabin === 'economy') {
      url.searchParams.append('exclude_basic_economy', 'true');
    }

    if (flight.searchMode === 'Route') {
      if (flight.maxStops !== undefined && flight.maxStops !== null && flight.maxStops > 0) {
        // SearchApi.io stops: one_stop_or_fewer, two_stops_or_fewer (omit for nonstop so all itineraries are captured)
        const searchApiStopsMap: Record<number, string> = {
          1: 'one_stop_or_fewer',
          2: 'two_stops_or_fewer',
        };
        if (searchApiStopsMap[flight.maxStops]) {
          url.searchParams.append('stops', searchApiStopsMap[flight.maxStops]);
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

      if (includeSet.size > 0) {
        url.searchParams.append('included_airlines', Array.from(includeSet).join(','));
      } else if (excludeSet.size > 0) {
        url.searchParams.append('excluded_airlines', Array.from(excludeSet).join(','));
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
          url.searchParams.append('included_airlines', legCarriers.join(','));
        }
      } else if (flight.airline) {
        const normalizedTarget = normalizeAirlineCode(flight.airline, flight.flightNumber || undefined);
        if (normalizedTarget && normalizedTarget !== 'UN') {
          url.searchParams.append('included_airlines', normalizedTarget);
        }
      }
    }

    console.log(`[SearchApi] Querying ${flight.origin} -> ${flight.destination} on ${flight.departureDate}`);
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(25_000),
    });

    if (response.status === 429) {
      console.warn("[SearchApi] Rate limit (HTTP 429)");
      return { price: null, status: 'RateLimited', errorMessage: 'SearchApi.io rate limit (HTTP 429)' };
    }

    if (!response.ok) {
      const errorText = await response.text();
      let parsedMessage = errorText;
      try {
        const json = JSON.parse(errorText);
        options?.onRawPayload?.(json);
        parsedMessage = json.error || json.message || errorText;
      } catch {
        // use raw text
      }
      const safeMessage = redactProviderSecrets(String(parsedMessage), [apiKey]);
      console.error(`[SearchApi] HTTP ${response.status} ${response.statusText}: ${safeMessage}`);

      return {
        price: null,
        status: 'Error',
        errorMessage: `SearchApi HTTP ${response.status}: ${safeMessage}`,
      };
    }

    const data = (await response.json()) as SearchApiResponse;
    options?.onRawPayload?.(data);
    const bestFlights = data.best_flights || [];
    const otherFlights = data.other_flights || [];
    const allFlights = [...bestFlights, ...otherFlights];

    console.log(`[SearchApi] Returned ${allFlights.length} itineraries (${bestFlights.length} best, ${otherFlights.length} other)`);

    if (allFlights.length === 0) {
      if (data.error) {
        const errStr = String(data.error);
        if (errStr.toLowerCase().includes("hasn't returned any results") || errStr.toLowerCase().includes('no results')) {
          return { price: null, status: 'SoldOut', errorMessage: `SearchApi.io: ${errStr}` };
        }
        return { price: null, status: 'Error', errorMessage: `SearchApi.io error: ${errStr}` };
      }
      return { price: null, status: 'SoldOut', errorMessage: 'SearchApi.io returned 0 flight itineraries for this route and date' };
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
        const firstLeg: SearchApiFlightLeg = f.flights?.[0] || {};
        const lastLeg: SearchApiFlightLeg = f.flights?.[f.flights.length - 1] || firstLeg;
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

        const formatSearchApiDateTime = (
          airportPoint: SearchApiAirportPoint | undefined,
          fallbackDate?: string
        ): string | undefined => {
          const rawTime = typeof airportPoint?.time === 'string' ? airportPoint.time.trim() : '';
          if (!rawTime) return undefined;
          if (/^\d{4}-\d{2}-\d{2}[T\s]\d{1,2}:\d{2}/.test(rawTime)) {
            return rawTime;
          }
          const rawDate =
            typeof airportPoint?.date === 'string' && airportPoint.date.trim()
              ? airportPoint.date.trim()
              : fallbackDate || '';
          return rawDate ? `${rawDate} ${rawTime}` : rawTime;
        };

        const mappedLegs: RouteSegment[] | undefined = Array.isArray(f.flights)
          ? f.flights.map((leg) => {
              const segRawNum = (leg.flight_number || '').toString();
              const segCode = normalizeAirlineCode(leg.airline || '', segRawNum);
              return {
                airline: segCode,
                flightNumber: cleanFlightNumber(segRawNum, segCode),
                origin: (leg.departure_airport?.id || leg.departure_airport?.code || '').trim().toUpperCase(),
                destination: (leg.arrival_airport?.id || leg.arrival_airport?.code || '').trim().toUpperCase(),
                departureTime: formatSearchApiDateTime(leg.departure_airport, flight.departureDate) || '',
                arrivalTime: formatSearchApiDateTime(leg.arrival_airport) || '',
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
          departureTime: formatSearchApiDateTime(firstLeg.departure_airport, flight.departureDate),
          arrivalTime: formatSearchApiDateTime(lastLeg.arrival_airport),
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
      providerLabel: 'SearchApi.io',
      rawItineraryCount: allFlights.length,
    });
  } catch (error: any) {
    const msg = redactProviderSecrets(
      error?.message || 'Network exception calling SearchApi.io',
      [apiKey]
    );
    console.error("[SearchApi] Exception during request:", msg);
    return { price: null, status: 'Error', errorMessage: `SearchApi exception: ${msg}` };
  }
};