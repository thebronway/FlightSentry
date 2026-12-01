import { NextRequest } from 'next/server';
import { cleanupPastFlightsSchema } from '@/utils/validation';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { cleanupPastFlights, FlightServiceError } from '@/services/flights';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'admin');
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return authCheck.finish(
        badRequestError(
          'Request body must be a valid JSON object (e.g. {"scope":"all"} or {"scope":"retention","retentionDays":30}).',
          undefined,
          authCheck.rateLimit
        )
      );
    }

    const parsedResult = cleanupPastFlightsSchema.safeParse(body);
    if (!parsedResult.success) {
      return authCheck.finish(
        badRequestError(
          parsedResult.error.issues[0]?.message || 'Invalid cleanup-past payload.',
          parsedResult.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const result = cleanupPastFlights(parsedResult.data);
    return authCheck.finish(publicApiJson(result, { rateLimit: authCheck.rateLimit }));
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
    console.error('[PublicAPI] POST /api/v1/flights/cleanup-past failed:', error);
    return authCheck.finish(internalServerError('Failed to purge past flights.', authCheck.rateLimit));
  }
}