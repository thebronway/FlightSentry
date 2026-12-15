import { RouteItinerary, RouteSegment } from '../../types';
import { cleanFlightNumber, getAirlineName, normalizeAirlineCode } from '../../utils/airline';
import { extractIsoDatePrefix } from '../../utils/date';

export interface GoogleFlightsAirportPoint {
  id?: string;
  code?: string;
  date?: string;
  time?: string;
}

export interface GoogleFlightsLeg {
  airline?: string;
  flight_number?: string | number;
  departure_airport?: GoogleFlightsAirportPoint;
  arrival_airport?: GoogleFlightsAirportPoint;
  duration?: number;
}

export interface GoogleFlightsLayover {
  duration?: number | string;
}

export interface GoogleFlightsOption {
  price?: number | string;
  total_duration?: number;
  flights?: GoogleFlightsLeg[];
  layovers?: GoogleFlightsLayover[];
  departure_token?: string;
}

export interface GoogleFlightsJsonResponse {
  best_flights?: GoogleFlightsOption[];
  other_flights?: GoogleFlightsOption[];
  error?: string;
}

export interface MapGoogleFlightsOptions {
  combineAirportDateAndTime?: boolean;
  fallbackDepartureDate?: string;
  passengers?: number;
}

export function extractGoogleFlightsPrice(raw: number | string | undefined): number {
  if (typeof raw === 'number' && !Number.isNaN(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const parsed = parseFloat(raw.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

function formatAirportDateTime(
  airportPoint: GoogleFlightsAirportPoint | undefined,
  combineDateAndTime: boolean,
  fallbackDate?: string
): string | undefined {
  if (!combineDateAndTime) {
    return airportPoint?.time;
  }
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
}

export function mapGoogleFlightsOptions(
  allFlights: GoogleFlightsOption[],
  options: MapGoogleFlightsOptions = {}
): RouteItinerary[] {
  const combineDateAndTime = Boolean(options.combineAirportDateAndTime);
  const fallbackDate = options.fallbackDepartureDate;
  const paxCount =
    typeof options.passengers === 'number' && Number.isInteger(options.passengers)
      ? Math.min(9, Math.max(1, options.passengers))
      : 1;

  return allFlights
    .filter((f) => extractGoogleFlightsPrice(f.price) > 0)
    .map((f): RouteItinerary => {
      const firstLeg: GoogleFlightsLeg = f.flights?.[0] || {};
      const lastLeg: GoogleFlightsLeg = f.flights?.[f.flights.length - 1] || firstLeg;
      const rawAirline = firstLeg.airline || '';
      const rawFlightNum = (firstLeg.flight_number || '').toString();
      const code = normalizeAirlineCode(rawAirline, rawFlightNum);
      const flightNum = cleanFlightNumber(rawFlightNum, code);
      const stops = Math.max(0, (f.flights?.length || 1) - 1);

      const rawDep = firstLeg.departure_airport?.id || firstLeg.departure_airport?.code;
      const rawArr = lastLeg.arrival_airport?.id || lastLeg.arrival_airport?.code;
      const legOrigin =
        typeof rawDep === 'string' && rawDep.trim().length === 3
          ? rawDep.trim().toUpperCase()
          : undefined;
      const legDestination =
        typeof rawArr === 'string' && rawArr.trim().length === 3
          ? rawArr.trim().toUpperCase()
          : undefined;

      const layoverAirports =
        f.flights && f.flights.length > 1
          ? f.flights
              .slice(0, -1)
              .map((leg) => (leg.arrival_airport?.id || leg.arrival_airport?.code || '').trim().toUpperCase())
              .filter((c) => c.length === 3)
          : undefined;

      let maxLayoverMinutes: number | undefined = undefined;
      if (Array.isArray(f.layovers) && f.layovers.length > 0) {
        const durations = f.layovers
          .map((l) => Number(l.duration))
          .filter((d) => !Number.isNaN(d) && d > 0);
        if (durations.length > 0) {
          maxLayoverMinutes = Math.max(...durations);
        }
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
              departureTime:
                formatAirportDateTime(leg.departure_airport, combineDateAndTime, fallbackDate) || '',
              arrivalTime: formatAirportDateTime(leg.arrival_airport, combineDateAndTime) || '',
              durationMinutes: typeof leg.duration === 'number' ? leg.duration : 0,
            };
          })
        : undefined;

      const rawTotalPrice = extractGoogleFlightsPrice(f.price);
      const perPersonPrice =
        paxCount > 1 ? Math.round((rawTotalPrice / paxCount) * 100) / 100 : rawTotalPrice;
      const formattedDepTime = formatAirportDateTime(
        firstLeg.departure_airport,
        combineDateAndTime,
        fallbackDate
      );
      const resolvedDepDate =
        extractIsoDatePrefix(firstLeg.departure_airport?.date) ||
        extractIsoDatePrefix(formattedDepTime) ||
        extractIsoDatePrefix(fallbackDate) ||
        undefined;

      return {
        airline: code,
        airlineName: firstLeg.airline || getAirlineName(code),
        flightNumber: flightNum,
        origin: legOrigin,
        destination: legDestination,
        price: perPersonPrice,
        ...(paxCount > 1 ? { totalPrice: rawTotalPrice } : {}),
        ...(resolvedDepDate ? { departureDate: resolvedDepDate } : {}),
        departureTime: formattedDepTime,
        arrivalTime: formatAirportDateTime(lastLeg.arrival_airport, combineDateAndTime),
        duration: f.total_duration
          ? `${Math.floor(f.total_duration / 60)}h ${f.total_duration % 60}m`
          : undefined,
        durationMinutes: typeof f.total_duration === 'number' ? f.total_duration : undefined,
        stops,
        isNonstop: stops === 0,
        layoverAirports,
        maxLayoverMinutes,
        legs: mappedLegs,
        ...(typeof f.departure_token === 'string' && f.departure_token.trim()
          ? { departureToken: f.departure_token.trim() }
          : {}),
      };
    });
}