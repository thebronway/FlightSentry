import { NextRequest } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { publicFlightHistoryEntrySchema } from '@/utils/validation';
import { FlightServiceError, logManualHistoryEntry } from '@/services/flights';
import { parsePositiveIntParam } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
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

    const parsedResult = publicFlightHistoryEntrySchema.safeParse(body);
    if (!parsedResult.success) {
      return authCheck.finish(
        badRequestError(
          parsedResult.error.issues[0]?.message || 'Invalid price history entry payload.',
          parsedResult.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const result = logManualHistoryEntry(id, parsedResult.data);
    const defaultCurrency = (settingsDb.get().currency || 'USD').trim();

    return authCheck.finish(
      publicApiJson(
        {
          recorded: true,
          directMatch: result.directMatch,
          flight: serializePublicFlightSummary(result.flight, defaultCurrency),
          latestEntry: result.history[0] || null,
          totalHistoryCount: result.history.length,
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
    console.error('[PublicAPI] POST /api/v1/flights/[id]/history failed:', error);
    return authCheck.finish(internalServerError('Failed to record price history entry.', authCheck.rateLimit));
  }
}