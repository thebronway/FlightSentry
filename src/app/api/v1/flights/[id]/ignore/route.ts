import { NextRequest } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { FlightServiceError, updateFlightIgnoredItineraries } from '@/services/flights';
import { parsePositiveIntParam } from '@/utils/httpHeaders';
import { flightIgnoreActionSchema } from '@/utils/validation';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid flight ID.', undefined, authCheck.rateLimit));
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return authCheck.finish(
        badRequestError('Request body must be a valid JSON object.', undefined, authCheck.rateLimit)
      );
    }

    const parsed = flightIgnoreActionSchema.safeParse(body);
    if (!parsed.success) {
      return authCheck.finish(
        badRequestError(
          parsed.error.issues[0]?.message || 'Invalid ignore itinerary payload.',
          parsed.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const result = updateFlightIgnoredItineraries(id, parsed.data);
    const defaultCurrency = (settingsDb.get().currency || 'USD').trim();

    return authCheck.finish(
      publicApiJson(
        {
          updated: true,
          ignoredItineraries: result.ignoredItineraries,
          flight: serializePublicFlightSummary(result.flight, defaultCurrency),
        },
        { rateLimit: authCheck.rateLimit }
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
    console.error('[PublicAPI] POST /api/v1/flights/[id]/ignore failed:', error);
    return authCheck.finish(internalServerError('Failed to update ignored flights.', authCheck.rateLimit));
  }
}