import { Flight, AdapterExecutionOptions } from '../../types';
import { DataSourceResult } from './datasource';
import { normalizeAirlineCode, expandAlliancesToAirlines } from '../../utils/airline';
import { resolveToApiAirportCodes } from '../../utils/coLocations';
import { getTrackedFlightCarriers } from '../../utils/flightLegs';
import { redactProviderSecrets } from './secretRedaction';
import { matchesSingleDirectionItinerary } from '../../utils/trackedItinerary';
import { matchAndFilterItineraries } from './itineraryMatcher';
import { synthesizeMeteredDegradedFilters } from '../../utils/degradedFilters';
import { resolveEffectiveBaggageForQuery } from '../../utils/standardFareEstimation';
import { expandFlexDateWindow, normalizeDepartureFlexDays } from '../../utils/flexDates';
import { computeArrivalDayOffset, normalizeScheduleTime } from '../../utils/scheduleTime';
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

  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });

  if (
    flexDays > 0 &&
    options?.meteredFlexMultiCreditEnabled === true &&
    flight.tripType !== 'round_trip' &&
    flight.searchMode === 'Route'
  ) {
    const targetDates = expandFlexDateWindow(flight.departureDate, flexDays, {
      minDate: options?.minDepartureDate,
      direction: flight.departureFlexDirection,
    });
    if (targetDates.length > 1) {
      const combinedItineraries = [];
      const rawByDate: Record<string, unknown> = {};
      let totalCredits = 0;
      let lastError: string | null = null;
      let degradedFilters: DataSourceResult['degradedFilters'] = undefined;

      for (const dateStr of targetDates) {
        let capturedRaw: unknown = null;
        const singleFlight: Flight = {
          ...flight,
          departureDate: dateStr,
          departureFlexDays: 0,
          departureFlexDirection: 'both',
        };
        const res = await checkFlightPrice(singleFlight, apiKey, currency, {
          minDepartureDate: options?.minDepartureDate,
          meteredFlexMultiCreditEnabled: false,
          onRawPayload: (raw) => {
            capturedRaw = raw;
          },
        });
        if (capturedRaw !== null) rawByDate[dateStr] = capturedRaw;
        if (res.status === 'RateLimited') {
          if (Object.keys(rawByDate).length > 0) options?.onRawPayload?.(rawByDate);
          return {
            price: null,
            status: 'RateLimited',
            creditsUsed: totalCredits,
            errorMessage: res.errorMessage || `SerpAPI rate limit (HTTP 429) on ${dateStr}`,
          };
        }
        if (res.status !== 'Error') {
          totalCredits += res.creditsUsed ?? 1;
        } else if (res.errorMessage) {
          lastError = res.errorMessage;
        }
        if (res.degradedFilters && res.degradedFilters.length > 0) {
          degradedFilters = res.degradedFilters;
        }
        if (res.status === 'Success' && Array.isArray(res.itineraries)) {
          combinedItineraries.push(
            ...res.itineraries.map((it) => ({
              ...it,
              departureDate: it.departureDate || dateStr,
            }))
          );
        }
      }

      if (Object.keys(rawByDate).length > 0) {
        options?.onRawPayload?.(rawByDate);
      }
      if (combinedItineraries.length === 0) {
        return {
          price: null,
          status: totalCredits > 0 ? 'SoldOut' : 'Error',
          creditsUsed: totalCredits || 1,
          errorMessage:
            lastError || `SerpAPI returned 0 matching itineraries across ${targetDates.length} flexible dates`,
          ...(degradedFilters ? { degradedFilters } : {}),
        };
      }

      const matched = matchAndFilterItineraries(flight, combinedItineraries, {
        providerLabel: 'SerpAPI',
        rawItineraryCount: combinedItineraries.length,
      });
      return {
        ...matched,
        creditsUsed: totalCredits || targetDates.length,
        ...(degradedFilters ? { degradedFilters } : {}),
      };
    }
  }

  try {
    const departureId = resolveToApiAirportCodes(flight.origin);
    const arrivalId = resolveToApiAirportCodes(flight.destination);
    const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);

    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.append('engine', 'google_flights');
    url.searchParams.append('departure_id', departureId);
    url.searchParams.append('arrival_id', arrivalId);
    url.searchParams.append('outbound_date', flight.departureDate);
    url.searchParams.append('type', isRoundTrip ? '1' : '2'); // 1 = Round-trip, 2 = One-way
    if (isRoundTrip && flight.returnDate) {
      url.searchParams.append('return_date', flight.returnDate);
    }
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
      // SerpAPI only accepts exclude_basic together with gl=us and Economy. Its docs say US domestic only,
      // but live searches confirmed it also works on US-Canada and Puerto Rico routes.
      url.searchParams.append('gl', 'us');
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
      if (flight.maxLayoverMinutes) {
        // SerpAPI takes a "min,max" range in minutes
        url.searchParams.append('layover_duration', `0,${flight.maxLayoverMinutes}`);
      }
    } else if (flight.searchMode === 'FlightNumber' && flight.monitorRouteAlternatives !== 1) {
      const carriers = getTrackedFlightCarriers(flight);
      if (carriers.length > 0) {
        url.searchParams.append('include_airlines', carriers.join(','));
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
      fallbackDepartureDate: flight.departureDate,
      passengers: baggage.passengers,
    });

    const degradedFilters = synthesizeMeteredDegradedFilters('serpapi', {
      cabinClass: flight.cabinClass,
      fareTier: flight.fareTier,
      carryOnBags: baggage.carryOnBags,
      checkedBags: baggage.explicitCheckedBags,
    });
    if (
      baggage.isInternationalRoute &&
      resolvedCabin === '1' &&
      flight.fareTier === 'Standard'
    ) {
      degradedFilters.push('exclude_basic_economy');
    }

    // Two-step outbound-token + return-leg query for specific Round-Trip flights (2 credits)
    if (isRoundTrip && flight.searchMode === 'FlightNumber') {
      const outboundMatch = [...parsedItineraries]
        .sort((a, b) => a.price - b.price)
        .find((it) =>
          matchesSingleDirectionItinerary(it, flight.airline, flight.flightNumber, flight.legs)
        );

      if (!outboundMatch || !outboundMatch.departureToken) {
        return {
          price: null,
          status: 'SoldOut',
          creditsUsed: 1,
          errorMessage: `SerpAPI returned ${allFlights.length} outbound options, but outbound flight ${flight.airline} ${flight.flightNumber || ''} was not found`,
          ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
        };
      }

      const retUrl = new URL(url.toString());
      retUrl.searchParams.delete('include_airlines');
      retUrl.searchParams.delete('exclude_airlines');
      retUrl.searchParams.set('departure_token', outboundMatch.departureToken);

      const retRes = await fetch(retUrl.toString(), {
        signal: AbortSignal.timeout(25_000),
      });
      if (retRes.status === 429) {
        return {
          price: null,
          status: 'RateLimited',
          creditsUsed: 1,
          errorMessage: 'SerpAPI rate limit (HTTP 429) on return-leg lookup',
        };
      }
      if (!retRes.ok) {
        const retErrText = await retRes.text();
        return {
          price: null,
          status: 'Error',
          creditsUsed: 1,
          errorMessage: `SerpAPI return-leg HTTP ${retRes.status}: ${redactProviderSecrets(retErrText, [apiKey])}`,
        };
      }

      const retData = (await retRes.json()) as GoogleFlightsJsonResponse;
      options?.onRawPayload?.({ outbound: data, returnLeg: retData });
      const retAll = [...(retData.best_flights || []), ...(retData.other_flights || [])];
      const retParsed = mapGoogleFlightsOptions(retAll, {
        combineAirportDateAndTime: false,
        passengers: baggage.passengers,
      });

      const returnMatch = [...retParsed]
        .sort((a, b) => a.price - b.price)
        .find((it) =>
          matchesSingleDirectionItinerary(
            it,
            flight.returnAirline,
            flight.returnFlightNumber,
            flight.returnLegs
          )
        );

      if (!returnMatch || returnMatch.price <= 0) {
        return {
          price: null,
          status: 'SoldOut',
          creditsUsed: 2,
          errorMessage: `SerpAPI returned ${retAll.length} return options, but return flight ${flight.returnAirline || ''} ${flight.returnFlightNumber || ''} was not found`,
          ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
        };
      }

      const rawOutDep = outboundMatch.departureTime || outboundMatch.legs?.[0]?.departureTime;
      const rawOutArr =
        outboundMatch.arrivalTime ||
        outboundMatch.legs?.[outboundMatch.legs.length - 1]?.arrivalTime;
      const rawRetDep = returnMatch.departureTime || returnMatch.legs?.[0]?.departureTime;
      const rawRetArr =
        returnMatch.arrivalTime || returnMatch.legs?.[returnMatch.legs.length - 1]?.arrivalTime;

      const combinedItinerary = {
        ...outboundMatch,
        price: returnMatch.price,
        ...(returnMatch.totalPrice ? { totalPrice: returnMatch.totalPrice } : {}),
        returnAirline: returnMatch.airline,
        returnAirlineName: returnMatch.airlineName,
        returnFlightNumber: returnMatch.flightNumber,
        returnOrigin: returnMatch.origin,
        returnDestination: returnMatch.destination,
        returnDepartureTime: returnMatch.departureTime,
        returnArrivalTime: returnMatch.arrivalTime,
        returnDuration: returnMatch.duration,
        returnDurationMinutes: returnMatch.durationMinutes,
        returnStops: returnMatch.stops,
        returnIsNonstop: returnMatch.isNonstop,
        returnLayoverAirports: returnMatch.layoverAirports,
        returnMaxLayoverMinutes: returnMatch.maxLayoverMinutes,
        returnLegs: returnMatch.legs,
      };

      // Alternatives come from the first search, so they have no return flight details
      const itineraries =
        flight.monitorRouteAlternatives === 1
          ? matchAndFilterItineraries(
              flight,
              [combinedItinerary, ...parsedItineraries.filter((it) => it !== outboundMatch)],
              { providerLabel: 'SerpAPI' }
            ).itineraries ?? [combinedItinerary]
          : [combinedItinerary];

      return {
        price: returnMatch.price,
        status: 'Success',
        creditsUsed: 2,
        leadingAirline: flight.airline || outboundMatch.airline,
        leadingFlightNumber: flight.flightNumber,
        matchedDepartureTime: normalizeScheduleTime(rawOutDep),
        matchedArrivalTime: normalizeScheduleTime(rawOutArr),
        matchedArrivalDayOffset: computeArrivalDayOffset(rawOutDep, rawOutArr, flight.departureDate),
        matchedReturnDepartureTime: normalizeScheduleTime(rawRetDep),
        matchedReturnArrivalTime: normalizeScheduleTime(rawRetArr),
        matchedReturnArrivalDayOffset: computeArrivalDayOffset(rawRetDep, rawRetArr, flight.returnDate),
        itineraries,
        ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
      };
    }

    const matched = matchAndFilterItineraries(flight, parsedItineraries, {
      providerLabel: 'SerpAPI',
      rawItineraryCount: allFlights.length,
    });
    return degradedFilters.length > 0 ? { ...matched, degradedFilters } : matched;
  } catch (error: any) {
    const msg = redactProviderSecrets(error?.message || String(error), [apiKey]);
    console.error("Error fetching from SerpApi:", msg);
    return { price: null, status: 'Error', errorMessage: `SerpAPI exception: ${msg}` };
  }
};