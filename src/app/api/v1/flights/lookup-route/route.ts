import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, notFoundError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { publicRouteLookupSchema } from '@/utils/validation';
import { FlightServiceError, lookupAndLogFlightRoute } from '@/services/flights';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return authCheck.finish(
        badRequestError('Request body must be a valid JSON object.', undefined, authCheck.rateLimit)
      );
    }

    const parsedResult = publicRouteLookupSchema.safeParse(body);
    if (!parsedResult.success) {
      return authCheck.finish(
        badRequestError(
          parsedResult.error.issues[0]?.message || 'Valid carrier code and flight number are required.',
          parsedResult.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const output = await lookupAndLogFlightRoute(parsedResult.data);
    if (!output.result.success) {
      return authCheck.finish(
        notFoundError(
          output.result.error || `No route found for ${output.airline} ${output.flightNumber}.`,
          authCheck.rateLimit
        )
      );
    }

    return authCheck.finish(
      publicApiJson(
        {
          airline: output.airline,
          flightNumber: output.flightNumber,
          departureDate: output.departureDate,
          origin: output.result.origin || null,
          destination: output.result.destination || null,
          routes: output.result.routes || [],
          source: output.result.source || 'aviation-db',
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
    console.error('[PublicAPI] POST /api/v1/flights/lookup-route failed:', error);
    return authCheck.finish(internalServerError('Route lookup failed.', authCheck.rateLimit));
  }
}