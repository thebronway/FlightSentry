import { NextRequest } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { publicFlightRebookSchema } from '@/utils/validation';
import { FlightServiceError, rebookFlight } from '@/services/flights';

export const dynamic = 'force-dynamic';

function parseFlightId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = parseInt(rawId, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseFlightId(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid flight ID.', undefined, authCheck.rateLimit));
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return authCheck.finish(
        badRequestError('Request body must be a valid JSON object.', undefined, authCheck.rateLimit)
      );
    }

    const parsedResult = publicFlightRebookSchema.safeParse(body);
    if (!parsedResult.success) {
      return authCheck.finish(
        badRequestError(
          parsedResult.error.issues[0]?.message || 'Invalid rebook payload.',
          parsedResult.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const result = rebookFlight(id, { ...parsedResult.data, requireBooked: true });
    const defaultCurrency = (settingsDb.get().currency || 'USD').trim();

    return authCheck.finish(
      publicApiJson(
        {
          rebooked: true,
          previousPurchasePrice: result.previousPurchasePrice,
          newPurchasePrice: result.newPurchasePrice,
          creditClaimed: result.creditClaimed,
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
    console.error('[PublicAPI] POST /api/v1/flights/[id]/rebook failed:', error);
    return authCheck.finish(internalServerError('Failed to record flight rebook adjustment.', authCheck.rateLimit));
  }
}