import { lookupFlightRoute, RouteLookupResult } from '@/services/providers/flightLookup';
import { isValidAirlineCode, normalizeAirlineCode } from '@/utils/airline';
import { logsDb } from '@/db/logs';
import { FlightServiceError } from './errors';

export interface LookupRouteOutput {
  airline: string;
  flightNumber: string;
  departureDate: string | null;
  result: RouteLookupResult;
}

export async function lookupAndLogFlightRoute(params: {
  airline?: string | null;
  flightNumber?: string | null;
  departureDate?: string | null;
  searchToken?: string | null;
}): Promise<LookupRouteOutput> {
  const startTime = Date.now();
  const rawAirline = params.airline?.trim();
  const rawFlightNumber = params.flightNumber?.trim();
  const departureDate = params.departureDate?.trim() || undefined;

  const normalizedAirline = rawAirline ? normalizeAirlineCode(rawAirline, rawFlightNumber) : '';
  const cleanAirline =
    normalizedAirline && normalizedAirline !== 'UN' && isValidAirlineCode(normalizedAirline)
      ? normalizedAirline
      : rawAirline
      ? rawAirline.toUpperCase()
      : '';
  const cleanFlightNumber = rawFlightNumber ? rawFlightNumber.replace(/\D/g, '') : '';

  if (!isValidAirlineCode(cleanAirline) || !cleanFlightNumber || !/^\d{1,5}$/.test(cleanFlightNumber)) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Valid carrier code and numeric flight number are required'
    );
  }

  if (departureDate && !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
    throw new FlightServiceError(400, 'bad_request', 'Departure date must be YYYY-MM-DD');
  }

  try {
    const result = await lookupFlightRoute(cleanAirline, cleanFlightNumber, departureDate, {
      searchToken: params.searchToken,
    });
    const durationMs = Date.now() - startTime;

    const routeSummary =
      result.success && result.routes && result.routes.length > 1
        ? result.routes.map((r) => `${r.origin} → ${r.destination}`).join(', ')
        : result.success && result.origin && result.destination
        ? `${result.origin} → ${result.destination}`
        : null;

    const sourceDetail = result.success
      ? `Source: ${result.source || 'aviation-db'}${
          result.routes && result.routes.length > 1 ? ` (${result.routes.length} routes)` : ''
        }`
      : 'Route not found';

    try {
      logsDb.insert({
        provider: 'flight-route-lookup',
        route: routeSummary,
        flightNumber: `${cleanAirline} ${cleanFlightNumber}`,
        departureDate: departureDate || null,
        status: result.success ? 'Success' : 'Error',
        statusCode: result.success ? 200 : 404,
        errorMessage: result.error || sourceDetail,
        durationMs,
      });
    } catch (logErr) {
      console.error('[RouteLookup] Failed to record route lookup log:', logErr);
    }

    return {
      airline: cleanAirline,
      flightNumber: cleanFlightNumber,
      departureDate: departureDate || null,
      result,
    };
  } catch (error: any) {
    const durationMs = Date.now() - startTime;
    try {
      logsDb.insert({
        provider: 'flight-route-lookup',
        route: null,
        flightNumber: `${cleanAirline} ${cleanFlightNumber}`,
        departureDate: departureDate || null,
        status: 'Error',
        statusCode: 500,
        errorMessage: error?.message || 'Route lookup failed',
        durationMs,
      });
    } catch {}
    throw error;
  }
}