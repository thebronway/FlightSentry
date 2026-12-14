import { Flight, AdapterExecutionOptions } from '../../types';
import { DataSourceResult } from './datasource';
import { normalizeAirlineCode, expandAlliancesToAirlines } from '../../utils/airline';
import { resolveToApiAirportCodes } from '../../utils/coLocations';
import { parseFlightLegs, getLegUniqueCarriers } from '../../utils/flightLegs';
import { redactProviderSecrets } from './secretRedaction';
import { matchAndFilterItineraries } from './itineraryMatcher';
import { synthesizeMeteredDegradedFilters } from '../../utils/degradedFilters';
import { resolveEffectiveBaggageForQuery } from '../../utils/standardFareEstimation';
import { GoogleFlightsJsonResponse, mapGoogleFlightsOptions } from './googleFlightsJsonMapper';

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
    const baggage = resolveEffectiveBaggageForQuery(flight);

    url.searchParams.append('travel_class', resolvedCabin);

    if (baggage.passengers > 1) {
      url.searchParams.append('adults', String(baggage.passengers));
    }
    if (baggage.carryOnBags > 0) {
      url.searchParams.append('bags', String(baggage.carryOnBags * baggage.passengers));
    }

    if (
      flight.fareTier === 'Standard' &&
      resolvedCabin === '1' &&
      !baggage.isInternationalRoute
    ) {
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

      const includeSet = new Set<string>(expandAlliancesToAirlines(flight.includedAirlines));
      if (flight.airline && flight.airline.toUpperCase() !== 'ALL') {
        const normalizedTarget = normalizeAirlineCode(flight.airline);
        if (normalizedTarget && normalizedTarget !== 'UN') {
          includeSet.add(normalizedTarget);
        }
      }

      const excludeSet = new Set<string>(expandAlliancesToAirlines(flight.excludedAirlines));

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

    const data = (await response.json()) as GoogleFlightsJsonResponse;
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

    const parsedItineraries = mapGoogleFlightsOptions(allFlights, {
      combineAirportDateAndTime: false,
      passengers: baggage.passengers,
    });

    const matched = matchAndFilterItineraries(flight, parsedItineraries, {
      providerLabel: 'SerpAPI',
      rawItineraryCount: allFlights.length,
    });
    const degradedFilters = synthesizeMeteredDegradedFilters('serpapi', {
      cabinClass: flight.cabinClass,
      fareTier: flight.fareTier,
      carryOnBags: baggage.carryOnBags,
      checkedBags: baggage.effectiveCheckedBags,
    });
    if (
      baggage.isInternationalRoute &&
      resolvedCabin === '1' &&
      flight.fareTier === 'Standard'
    ) {
      degradedFilters.push('exclude_basic_economy');
    }
    return degradedFilters.length > 0 ? { ...matched, degradedFilters } : matched;
  } catch (error: any) {
    const msg = redactProviderSecrets(error?.message || String(error), [apiKey]);
    console.error("Error fetching from SerpApi:", msg);
    return { price: null, status: 'Error', errorMessage: `SerpAPI exception: ${msg}` };
  }
};