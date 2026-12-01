import { NextRequest } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { FlightServiceError, runLiveFlightCheck } from '@/services/flights';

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

    const result = await runLiveFlightCheck(id, 'api-v1');
    const defaultCurrency = (settingsDb.get().currency || 'USD').trim();

    return authCheck.finish(
      publicApiJson(
        {
          success: result.success,
          status: result.status,
          price: result.price,
          previousPrice: result.previousPrice,
          providerUsed: result.providerUsed,
          nextCheckAt: result.nextCheckAt,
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
    console.error('[PublicAPI] POST /api/v1/flights/[id]/check failed:', error);
    return authCheck.finish(internalServerError('Failed to execute live price check.', authCheck.rateLimit));
  }
}