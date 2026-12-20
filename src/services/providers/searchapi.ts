import { DataSourceResult } from './datasource';
import { Flight, AdapterExecutionOptions } from '../../types';
import { normalizeAirlineCode, expandAlliancesToAirlines } from '../../utils/airline';
import { resolveToApiAirportCodes } from '../../utils/coLocations';
import { getTrackedFlightCarriers } from '../../utils/flightLegs';
import { redactProviderSecrets } from './secretRedaction';
import { matchesSingleDirectionItinerary } from '../../utils/trackedItinerary';
import { matchAndFilterItineraries } from './itineraryMatcher';
import { synthesizeMeteredDegradedFilters } from '../../utils/degradedFilters';
import { isBasicUnfilteredOnSearchApi, resolveEffectiveBaggageForQuery } from '../../utils/standardFareEstimation';
import { expandFlexDateWindow, normalizeDepartureFlexDays } from '../../utils/flexDates';
import { computeArrivalDayOffset, normalizeScheduleTime } from '../../utils/scheduleTime';
import { GoogleFlightsJsonResponse, mapGoogleFlightsOptions } from './googleFlightsJsonMapper';

/** Searches that include hidden flights regularly take around 20 seconds. */
const REQUEST_TIMEOUT_MS = 60_000;

export const checkSearchApiPrice = async (
  flight: Flight,
  apiKey: string,
  currency: string = 'USD',
  options?: AdapterExecutionOptions
): Promise<DataSourceResult> => {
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
      let standardFareEstimated = false;

      for (const dateStr of targetDates) {
        let capturedRaw: unknown = null;
        const singleFlight: Flight = {
          ...flight,
          departureDate: dateStr,
          departureFlexDays: 0,
          departureFlexDirection: 'both',
        };
        const res = await checkSearchApiPrice(singleFlight, apiKey, currency, {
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
            errorMessage: res.errorMessage || `SearchApi.io rate limit (HTTP 429) on ${dateStr}`,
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
        if (res.standardFareEstimated) {
          standardFareEstimated = true;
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
            lastError ||
            `SearchApi.io returned 0 matching itineraries across ${targetDates.length} flexible dates`,
          ...(degradedFilters ? { degradedFilters } : {}),
          ...(standardFareEstimated ? { standardFareEstimated: true } : {}),
        };
      }

      const matched = matchAndFilterItineraries(flight, combinedItineraries, {
        providerLabel: 'SearchApi.io',
        rawItineraryCount: combinedItineraries.length,
      });
      return {
        ...matched,
        creditsUsed: totalCredits || targetDates.length,
        ...(degradedFilters ? { degradedFilters } : {}),
        ...(standardFareEstimated ? { standardFareEstimated: true } : {}),
      };
    }
  }

  try {
    const url = new URL('https://www.searchapi.io/api/v1/search');
    const headers = { Authorization: `Bearer ${apiKey}` };
    url.searchParams.append('engine', 'google_flights');
    if (!flight.origin || !flight.destination) {
      console.error(`SearchApi.io validation failed: Origin and Destination are required. (Flight ID: ${flight.id})`);
      return { price: null, status: 'Error' };
    }

    const departureId = resolveToApiAirportCodes(flight.origin);
    const arrivalId = resolveToApiAirportCodes(flight.destination);
    const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);

    url.searchParams.append('departure_id', departureId);
    url.searchParams.append('arrival_id', arrivalId);
    url.searchParams.append('outbound_date', flight.departureDate);
    url.searchParams.append('flight_type', isRoundTrip ? 'round_trip' : 'one_way');
    if (isRoundTrip && flight.returnDate) {
      url.searchParams.append('return_date', flight.returnDate);
    }
    url.searchParams.append('currency', currency || 'USD');
    url.searchParams.append('hl', 'en');

    const searchApiCabinMap: Record<string, string> = {
      economy: 'economy',
      premium_economy: 'premium_economy',
      business: 'business',
      first: 'first_class',
    };
    const resolvedCabin = searchApiCabinMap[flight.cabinClass || 'economy'] || 'economy';
    const baggage = resolveEffectiveBaggageForQuery(flight);

    url.searchParams.append('travel_class', resolvedCabin);
    // show_hidden_flights has no effect without expanded_search
    url.searchParams.append('show_hidden_flights', 'true');
    url.searchParams.append('expanded_search', 'true');

    if (baggage.passengers > 1) {
      url.searchParams.append('adults', String(baggage.passengers));
    }
    if (baggage.carryOnBags > 0) {
      url.searchParams.append('carry_on_bags', String(baggage.carryOnBags * baggage.passengers));
    }
    if (baggage.effectiveCheckedBags > 0) {
      // SearchApi.io caps checked_bags at total passenger count (1 per adult)
      const apiCheckedBags = Math.min(
        baggage.effectiveCheckedBags * baggage.passengers,
        baggage.passengers
      );
      url.searchParams.append('checked_bags', String(apiCheckedBags));
    }

    // SearchApi.io only supports exclude_basic_economy on US/CA Economy routes
    if (
      flight.fareTier === 'Standard' &&
      resolvedCabin === 'economy' &&
      !baggage.isInternationalRoute
    ) {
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

      const includeSet = new Set<string>(expandAlliancesToAirlines(flight.includedAirlines));
      if (flight.airline && flight.airline.toUpperCase() !== 'ALL') {
        const normalizedTarget = normalizeAirlineCode(flight.airline);
        if (normalizedTarget && normalizedTarget !== 'UN') {
          includeSet.add(normalizedTarget);
        }
      }

      const excludeSet = new Set<string>(expandAlliancesToAirlines(flight.excludedAirlines));

      if (includeSet.size > 0) {
        url.searchParams.append('included_airlines', Array.from(includeSet).join(','));
      } else if (excludeSet.size > 0) {
        url.searchParams.append('excluded_airlines', Array.from(excludeSet).join(','));
      }

      if (flight.excludedConnectingAirports) {
        url.searchParams.append('excluded_connecting_airports', flight.excludedConnectingAirports.replace(/\s+/g, ''));
      }
      if (flight.maxTotalDurationMinutes) {
        url.searchParams.append('max_flight_duration', String(flight.maxTotalDurationMinutes));
      }
      if (flight.maxLayoverMinutes) {
        // SearchApi.io accepts at most 1,800 minutes
        url.searchParams.append('layover_duration_max', String(Math.min(flight.maxLayoverMinutes, 1800)));
      }
    } else if (flight.searchMode === 'FlightNumber' && flight.monitorRouteAlternatives !== 1) {
      const carriers = getTrackedFlightCarriers(flight);
      if (carriers.length > 0) {
        url.searchParams.append('included_airlines', carriers.join(','));
      }
    }

    console.log(`[SearchApi] Querying ${flight.origin} -> ${flight.destination} on ${flight.departureDate}`);
    const response = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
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

    const data = (await response.json()) as GoogleFlightsJsonResponse;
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

    const parsedItineraries = mapGoogleFlightsOptions(allFlights, {
      combineAirportDateAndTime: true,
      fallbackDepartureDate: flight.departureDate,
      passengers: baggage.passengers,
    });

    const degradedFilters = synthesizeMeteredDegradedFilters('searchapi', {
      cabinClass: flight.cabinClass,
      fareTier: flight.fareTier,
      carryOnBags: baggage.carryOnBags,
      checkedBags: baggage.effectiveCheckedBags,
    });
    if (isBasicUnfilteredOnSearchApi(flight)) {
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
          errorMessage: `SearchApi.io returned ${allFlights.length} outbound options, but outbound flight ${flight.airline} ${flight.flightNumber || ''} was not found`,
          ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
          ...(baggage.standardFareEstimated ? { standardFareEstimated: true } : {}),
        };
      }

      const retUrl = new URL(url.toString());
      retUrl.searchParams.delete('included_airlines');
      retUrl.searchParams.delete('excluded_airlines');
      retUrl.searchParams.set('departure_token', outboundMatch.departureToken);

      const retRes = await fetch(retUrl.toString(), {
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (retRes.status === 429) {
        return {
          price: null,
          status: 'RateLimited',
          creditsUsed: 1,
          errorMessage: 'SearchApi.io rate limit (HTTP 429) on return-leg lookup',
        };
      }
      if (!retRes.ok) {
        const retErrText = await retRes.text();
        return {
          price: null,
          status: 'Error',
          creditsUsed: 1,
          errorMessage: `SearchApi return-leg HTTP ${retRes.status}: ${redactProviderSecrets(retErrText, [apiKey])}`,
        };
      }

      const retData = (await retRes.json()) as GoogleFlightsJsonResponse;
      options?.onRawPayload?.({ outbound: data, returnLeg: retData });
      const retAll = [...(retData.best_flights || []), ...(retData.other_flights || [])];
      const retParsed = mapGoogleFlightsOptions(retAll, {
        combineAirportDateAndTime: true,
        fallbackDepartureDate: flight.returnDate || undefined,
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
          errorMessage: `SearchApi.io returned ${retAll.length} return options, but return flight ${flight.returnAirline || ''} ${flight.returnFlightNumber || ''} was not found`,
          ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
          ...(baggage.standardFareEstimated ? { standardFareEstimated: true } : {}),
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
              { providerLabel: 'SearchApi.io' }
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
        ...(baggage.standardFareEstimated ? { standardFareEstimated: true } : {}),
      };
    }

    const matched = matchAndFilterItineraries(flight, parsedItineraries, {
      providerLabel: 'SearchApi.io',
      rawItineraryCount: allFlights.length,
    });
    return {
      ...matched,
      ...(degradedFilters.length > 0 ? { degradedFilters } : {}),
      ...(baggage.standardFareEstimated ? { standardFareEstimated: true } : {}),
    };
  } catch (error: any) {
    const msg = redactProviderSecrets(
      error?.message || 'Network exception calling SearchApi.io',
      [apiKey]
    );
    console.error("[SearchApi] Exception during request:", msg);
    return { price: null, status: 'Error', errorMessage: `SearchApi exception: ${msg}` };
  }
};