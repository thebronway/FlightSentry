import { NextRequest } from 'next/server';
import { flightDb } from '@/db/flights';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { publicFlightCreateSchema } from '@/utils/validation';
import { createFlight, FlightServiceError } from '@/services/flights';

export const dynamic = 'force-dynamic';

const VALID_STATUS_FILTERS = new Set(['watching', 'booked', 'past']);
const VALID_MODE_FILTERS = new Set(['route', 'flightnumber']);

export async function GET(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  try {
    const settings = settingsDb.get();
    const { searchParams } = new URL(req.url);
    const statusParam = (searchParams.get('status') || '').trim().toLowerCase();
    const searchModeParam = (searchParams.get('searchMode') || '').trim().toLowerCase();
    const airlineParam = (searchParams.get('airline') || '').trim().toUpperCase();
    const originParam = (searchParams.get('origin') || '').trim().toUpperCase();
    const destinationParam = (searchParams.get('destination') || '').trim().toUpperCase();
    const isManualParam = (searchParams.get('isManual') || '').trim().toLowerCase();
    const isPausedParam = (searchParams.get('isPaused') || '').trim().toLowerCase();
    const currencyParam = (searchParams.get('currency') || '').trim().toLowerCase();

    if (statusParam && !VALID_STATUS_FILTERS.has(statusParam)) {
      return authCheck.finish(
        badRequestError(
          'Invalid status filter. Allowed values: Watching, Booked, Past.',
          undefined,
          authCheck.rateLimit
        )
      );
    }

    if (searchModeParam && !VALID_MODE_FILTERS.has(searchModeParam)) {
      return authCheck.finish(
        badRequestError(
          'Invalid searchMode filter. Allowed values: Route, FlightNumber.',
          undefined,
          authCheck.rateLimit
        )
      );
    }

    let isManualFilter: boolean | null = null;
    if (isManualParam !== '') {
      if (isManualParam === 'true' || isManualParam === '1') {
        isManualFilter = true;
      } else if (isManualParam === 'false' || isManualParam === '0') {
        isManualFilter = false;
      } else {
        return authCheck.finish(
          badRequestError(
            'Invalid isManual filter. Allowed values: true, false, 1, 0.',
            undefined,
            authCheck.rateLimit
          )
        );
      }
    }

    let isPausedFilter: boolean | null = null;
    if (isPausedParam !== '') {
      if (isPausedParam === 'true' || isPausedParam === '1') {
        isPausedFilter = true;
      } else if (isPausedParam === 'false' || isPausedParam === '0') {
        isPausedFilter = false;
      } else {
        return authCheck.finish(
          badRequestError(
            'Invalid isPaused filter. Allowed values: true, false, 1, 0.',
            undefined,
            authCheck.rateLimit
          )
        );
      }
    }

    const STATUS_MAP: Record<string, 'Watching' | 'Booked' | 'Past'> = {
      watching: 'Watching',
      booked: 'Booked',
      past: 'Past',
    };
    const MODE_MAP: Record<string, 'Route' | 'FlightNumber'> = {
      route: 'Route',
      flightnumber: 'FlightNumber',
    };

    const defaultCurrency = (settings.currency || 'USD').trim();
    let flights = flightDb.getAll({
      status: statusParam ? STATUS_MAP[statusParam] : undefined,
      isPaused: isPausedFilter !== null ? (isPausedFilter ? 1 : 0) : undefined,
      searchMode: searchModeParam ? MODE_MAP[searchModeParam] : undefined,
      isManual: isManualFilter !== null ? (isManualFilter ? 1 : 0) : undefined,
    });

    if (airlineParam) {
      flights = flights.filter((f) => {
        const primary = (f.airline || '').toUpperCase();
        const booking = (f.bookingAirline || '').toUpperCase();
        return primary === airlineParam || booking === airlineParam;
      });
    }
    if (originParam) {
      flights = flights.filter((f) =>
        (f.origin || '').split(',').map((t) => t.trim().toUpperCase()).filter(Boolean).includes(originParam)
      );
    }
    if (destinationParam) {
      flights = flights.filter((f) =>
        (f.destination || '').split(',').map((t) => t.trim().toUpperCase()).filter(Boolean).includes(destinationParam)
      );
    }
    if (currencyParam) {
      flights = flights.filter((f) => (f.currency || defaultCurrency).toLowerCase() === currencyParam);
    }

    const serialized = flights.map((f) => serializePublicFlightSummary(f, defaultCurrency));

    return authCheck.finish(
      publicApiJson(
        { flights: serialized, count: serialized.length, defaultCurrency },
        { rateLimit: authCheck.rateLimit }
      )
    );
  } catch (error) {
    console.error('[PublicAPI] GET /api/v1/flights failed:', error);
    return authCheck.finish(internalServerError('Failed to fetch flights.', authCheck.rateLimit));
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return authCheck.finish(
        badRequestError('Request body must be a valid JSON object.', undefined, authCheck.rateLimit)
      );
    }

    const parsedResult = publicFlightCreateSchema.safeParse(body);
    if (!parsedResult.success) {
      return authCheck.finish(
        badRequestError(
          parsedResult.error.issues[0]?.message || 'Invalid flight payload.',
          parsedResult.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const result = await createFlight(parsedResult.data);
    const defaultCurrency = (settingsDb.get().currency || 'USD').trim();

    return authCheck.finish(
      publicApiJson(
        {
          flight: serializePublicFlightSummary(result.flight, defaultCurrency),
          initialCheckExecuted: result.initialCheckExecuted,
          ...(result.initialCheckExecuted
            ? {
                providerUsed: result.providerUsed,
                scraperEngine: result.scraperEngine ?? null,
                degradedFilters: result.degradedFilters,
                standardFareEstimated: Boolean(result.standardFareEstimated),
              }
            : {}),
        },
        { status: 201, rateLimit: authCheck.rateLimit }
      )
    );
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return authCheck.finish(
        publicApiError({
          status: error.status,
          code: error.code,
          message: error.message,
          rateLimit: authCheck.rateLimit,
        })
      );
    }
    console.error('[PublicAPI] POST /api/v1/flights failed:', error);
    return authCheck.finish(internalServerError('Failed to create flight.', authCheck.rateLimit));
  }
}