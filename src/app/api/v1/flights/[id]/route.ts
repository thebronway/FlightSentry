import { NextRequest } from 'next/server';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { badRequestError, internalServerError, notFoundError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { serializePublicFlightDetail, serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';
import { publicFlightPatchSchema } from '@/utils/validation';
import { deleteFlight, FlightServiceError, updateFlight } from '@/services/flights';

export const dynamic = 'force-dynamic';

function parseFlightId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = parseInt(rawId, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseFlightId(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid flight ID.', undefined, authCheck.rateLimit));
    }

    const flight = flightDb.getById(id);
    if (!flight) {
      return authCheck.finish(notFoundError('Flight not found.', authCheck.rateLimit));
    }

    const { searchParams } = new URL(req.url);
    const limitParam = searchParams.get('limit');
    const offsetParam = searchParams.get('offset');

    let limit = 50;
    if (limitParam !== null && limitParam.trim() !== '') {
      const parsedLimit = Number(limitParam);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 200) {
        return authCheck.finish(
          badRequestError('limit must be an integer between 1 and 200.', undefined, authCheck.rateLimit)
        );
      }
      limit = parsedLimit;
    }

    let offset = 0;
    if (offsetParam !== null && offsetParam.trim() !== '') {
      const parsedOffset = Number(offsetParam);
      if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
        return authCheck.finish(
          badRequestError('offset must be a non-negative integer.', undefined, authCheck.rateLimit)
        );
      }
      offset = parsedOffset;
    }

    const settings = settingsDb.get();
    const allHistory = historyDb.getByFlightId(id);
    const pagedItems = allHistory.slice(offset, offset + limit);
    const detail = serializePublicFlightDetail(flight, allHistory, settings);

    return authCheck.finish(
      publicApiJson(
        {
          flight: detail,
          priceHistory: {
            items: pagedItems,
            total: allHistory.length,
            limit,
            offset,
            hasMore: offset + pagedItems.length < allHistory.length,
          },
        },
        { rateLimit: authCheck.rateLimit }
      )
    );
  } catch (error) {
    console.error('[PublicAPI] GET /api/v1/flights/[id] failed:', error);
    return authCheck.finish(internalServerError('Failed to load flight details.', authCheck.rateLimit));
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseFlightId(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid flight ID.', undefined, authCheck.rateLimit));
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      return authCheck.finish(
        badRequestError('Request body must contain at least one updatable field.', undefined, authCheck.rateLimit)
      );
    }

    const parsedResult = publicFlightPatchSchema.safeParse(body);
    if (!parsedResult.success) {
      return authCheck.finish(
        badRequestError(
          parsedResult.error.issues[0]?.message || 'Invalid flight update payload.',
          parsedResult.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const updated = updateFlight(id, parsedResult.data, { mode: 'patch' });
    const defaultCurrency = (settingsDb.get().currency || 'USD').trim();

    return authCheck.finish(
      publicApiJson(
        { flight: serializePublicFlightSummary(updated, defaultCurrency) },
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
    console.error('[PublicAPI] PATCH /api/v1/flights/[id] failed:', error);
    return authCheck.finish(internalServerError('Failed to update flight.', authCheck.rateLimit));
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseFlightId(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid flight ID.', undefined, authCheck.rateLimit));
    }

    deleteFlight(id, { requireExisting: true });

    return authCheck.finish(
      publicApiJson({ deleted: true, id }, { rateLimit: authCheck.rateLimit })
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
    console.error('[PublicAPI] DELETE /api/v1/flights/[id] failed:', error);
    return authCheck.finish(internalServerError('Failed to delete flight.', authCheck.rateLimit));
  }
}