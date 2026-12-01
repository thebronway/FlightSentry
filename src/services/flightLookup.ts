import packageInfo from '../../package.json';
import { normalizeAirlineCode, isValidAirlineCode, getIcaoAirlineCode } from '../utils/airline';
import { isMetroCode } from '../utils/coLocations';
import { beginSearchTelemetry, finishSearchTelemetry } from './searchTelemetry';

const USER_AGENT = `FlightSentry/${packageInfo.version}`;

export interface DetectedRouteCandidate {
  origin: string;
  destination: string;
  airlineName?: string;
  source?: 'adsbdb' | 'schedule_api';
}

export interface RouteLookupResult {
  success: boolean;
  origin?: string;
  destination?: string;
  airlineName?: string;
  airlineCode?: string;
  flightNumber?: string;
  source?: 'adsbdb' | 'schedule_api';
  routes?: DetectedRouteCandidate[];
  error?: string;
}

const NON_AIRPORT_TOKENS = new Set([
  'THE', 'AND', 'FOR', 'NOT', 'YOU', 'ALL', 'CAN', 'HER', 'WAS', 'ONE', 'OUR', 'OUT',
  'DAY', 'GET', 'HAS', 'HIM', 'HIS', 'HOW', 'ITS', 'MAY', 'NEW', 'NOW', 'OLD', 'SEE',
  'TWO', 'WAY', 'WHO', 'DID', 'LET', 'PUT', 'SAY', 'SHE', 'TOO', 'USE', 'FLY', 'AIR',
  'JET', 'NON', 'VIA', 'UTC', 'GMT', 'EST', 'PST', 'CST', 'MST', 'EDT', 'PDT', 'CDT',
  'MDT', 'API', 'APP', 'WEB', 'COM', 'ORG', 'NET', 'GOV', 'EDU', 'PDF', 'XML', 'CSS',
  'DIV', 'IMG', 'URL', 'FAQ', 'MAP', 'TOP', 'END', 'MIN', 'MAX', 'AVG', 'PER', 'HRS',
  'SEC', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'JAN', 'FEB', 'MAR', 'APR',
  'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'ETA', 'ETD', 'STD', 'STA', 'ATD',
  'ATA', 'PNR', 'PAX', 'USA', 'USD', 'EUR', 'GBP', 'CAD', 'AUD',
]);

export const lookupFlightRoute = async (
  airline: string,
  flightNumber: string,
  departureDate?: string | null
): Promise<RouteLookupResult> => {
  const normalizedCarrier = normalizeAirlineCode(airline, flightNumber);
  const cleanAirline =
    normalizedCarrier !== 'UN' && isValidAirlineCode(normalizedCarrier)
      ? normalizedCarrier
      : airline.trim().toUpperCase();
  const rawDigits = flightNumber.trim().replace(/\D/g, '');
  const cleanFlightNumber = rawDigits.replace(/^0+(?=\d)/, '') || rawDigits;
  const flightKey = `${cleanAirline}${cleanFlightNumber}`;
  const icaoCode = getIcaoAirlineCode(cleanAirline);
  const icaoKey = `${icaoCode}${cleanFlightNumber}`;

  console.log(`[FlightLookup] Zero-quota route detection started: Key="${flightKey}", ICAO="${icaoKey}"`);

  const telemetryId = beginSearchTelemetry({
    searchKind: 'route_lookup',
    context: `${cleanAirline} ${cleanFlightNumber} • Route Lookup`,
    flightNumber: `${cleanAirline} ${cleanFlightNumber}`,
    departureDate: departureDate || null,
    activeProvider: 'aviation_db',
    totalProviders: 1,
  });

  const candidates: DetectedRouteCandidate[] = [];
  const addCandidate = (candidate: DetectedRouteCandidate) => {
    const origin = candidate.origin.trim().toUpperCase();
    const destination = candidate.destination.trim().toUpperCase();
    if (
      !/^[A-Z]{3}$/.test(origin) ||
      !/^[A-Z]{3}$/.test(destination) ||
      origin === destination ||
      isMetroCode(origin) ||
      isMetroCode(destination) ||
      NON_AIRPORT_TOKENS.has(origin) ||
      NON_AIRPORT_TOKENS.has(destination)
    ) {
      return;
    }
    const existing = candidates.find(c => c.origin === origin && c.destination === destination);
    if (existing) {
      if (!existing.airlineName && candidate.airlineName) {
        existing.airlineName = candidate.airlineName;
      }
      return;
    }
    candidates.push({
      origin,
      destination,
      airlineName: candidate.airlineName,
      source: candidate.source,
    });
  };

  const expandStopSequence = (
    stops: string[],
    airlineName: string | undefined,
    source: DetectedRouteCandidate['source']
  ): DetectedRouteCandidate[] => {
    const cleanStops = stops
      .map(s => s.trim().toUpperCase())
      .filter(s => /^[A-Z]{3}$/.test(s));
    const legs: DetectedRouteCandidate[] = [];
    for (let i = 0; i < cleanStops.length - 1; i++) {
      if (cleanStops[i] !== cleanStops[i + 1]) {
        legs.push({
          origin: cleanStops[i],
          destination: cleanStops[i + 1],
          airlineName,
          source,
        });
      }
    }
    return legs;
  };

  // 1. HexDB v2 Callsign Routes API (returns ordered `airports` stop list for multi-leg routes)
  const fetchHexDbRoutes = async (): Promise<DetectedRouteCandidate[]> => {
    const found: DetectedRouteCandidate[] = [];
    const callsigns = Array.from(new Set([icaoKey, flightKey]));
    for (const cs of callsigns) {
      try {
        const url = `https://hexdb.io/api/v2/routes/${encodeURIComponent(cs)}`;
        console.log(`[FlightLookup] Querying HexDB v2: ${url}`);
        const res = await fetch(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
        });

        if (res.ok) {
          const data = await res.json();
          const airportsList: any[] = Array.isArray(data?.airports) ? data.airports : [];
          if (airportsList.length >= 2) {
            const iataStops = airportsList
              .map((ap: any) => String(ap?.iata || '').trim().toUpperCase())
              .filter((code: string) => code.length === 3);
            const legs = expandStopSequence(iataStops, undefined, 'schedule_api');
            if (legs.length > 0) {
              found.push(...legs);
              break;
            }
          }

          const origIata = String(data?.origin?.iata || '').trim().toUpperCase();
          const destIata = String(data?.destination?.iata || '').trim().toUpperCase();
          if (origIata.length === 3 && destIata.length === 3 && origIata !== destIata) {
            found.push({
              origin: origIata,
              destination: destIata,
              source: 'schedule_api',
            });
            break;
          }
        }
      } catch (err: any) {
        console.warn(`[FlightLookup] HexDB lookup error for ${cs}:`, err.message);
      }
    }
    return found;
  };

  // 2. Keyless Open Aviation API (api.adsbdb.com - supports origin, optional midpoint, destination)
  const fetchAdsbRoutes = async (): Promise<DetectedRouteCandidate[]> => {
    const found: DetectedRouteCandidate[] = [];
    const candidateKeys = Array.from(new Set([icaoKey, flightKey]));
    for (const key of candidateKeys) {
      try {
        const url = `https://api.adsbdb.com/v0/callsign/${encodeURIComponent(key)}`;
        console.log(`[FlightLookup] Querying ADS-B: ${url}`);
        const res = await fetch(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
        });

        if (res.ok) {
          const data = await res.json();
          const route = data.response?.flightroute;
          const originIata = route?.origin?.iata_code?.toUpperCase();
          const midpointIata = route?.midpoint?.iata_code?.toUpperCase();
          const destIata = route?.destination?.iata_code?.toUpperCase();
          const airlineName = route?.airline?.name;

          if (originIata && destIata && originIata.length === 3 && destIata.length === 3) {
            if (midpointIata && midpointIata.length === 3) {
              found.push(
                ...expandStopSequence([originIata, midpointIata, destIata], airlineName, 'adsbdb')
              );
            } else {
              found.push({
                origin: originIata,
                destination: destIata,
                airlineName,
                source: 'adsbdb',
              });
            }
            break;
          }
        }
      } catch (err: any) {
        console.warn(`[FlightLookup] ADS-B lookup error for ${key}:`, err.message);
      }
    }
    return found;
  };

  const [hexDbRoutes, adsbRoutes] = await Promise.all([
    fetchHexDbRoutes(),
    fetchAdsbRoutes(),
  ]);

  hexDbRoutes.forEach(addCandidate);
  adsbRoutes.forEach(addCandidate);

  if (candidates.length > 0) {
    const primary = candidates[0];
    console.log(
      `[FlightLookup] Resolved ${candidates.length} route(s) for ${flightKey}: ${candidates
        .map(c => `${c.origin} -> ${c.destination}`)
        .join(', ')}`
    );
    finishSearchTelemetry(telemetryId, 'completed');
    return {
      success: true,
      origin: primary.origin,
      destination: primary.destination,
      airlineName: primary.airlineName,
      airlineCode: cleanAirline,
      flightNumber: cleanFlightNumber,
      source: primary.source,
      routes: candidates,
    };
  }

  console.warn(`[FlightLookup] Route could not be resolved automatically for ${cleanAirline} ${cleanFlightNumber}.`);
  const notFoundError = `Could not auto-detect route for ${cleanAirline} ${cleanFlightNumber}. Please enter Origin and Destination manually.`;
  finishSearchTelemetry(telemetryId, 'failed', notFoundError);
  return {
    success: false,
    airlineCode: cleanAirline,
    flightNumber: cleanFlightNumber,
    error: notFoundError,
  };
};