import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { dismissScheduleAlert, FlightServiceError } from '@/services/flights';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { parsePositiveIntParam } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid schedule change alert ID.', undefined, authCheck.rateLimit));
    }

    const alert = dismissScheduleAlert(id);
    return authCheck.finish(publicApiJson({ dismissed: true, alert }, { rateLimit: authCheck.rateLimit }));
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return authCheck.finish(
        publicApiError({ status: error.status, code: error.code, message: error.message, rateLimit: authCheck.rateLimit })
      );
    }
    console.error('[PublicAPI] POST /api/v1/schedule-alerts/[id]/dismiss failed:', error);
    return authCheck.finish(internalServerError('Failed to dismiss schedule change alert.', authCheck.rateLimit));
  }
}
