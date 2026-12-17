import { NextRequest } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { FlightServiceError, runLiveFlightCheck } from '@/services/flights';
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
          scraperEngine: result.scraperEngine,
          nextCheckAt: result.nextCheckAt,
          degradedFilters: result.degradedFilters,
          standardFareEstimated: result.standardFareEstimated,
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