import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError } from '@/services/flights';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { parsePositiveIntParam } from '@/utils/httpHeaders';
import { countInbox, dismissScheduleChange } from '@/services/inbox';
import { scheduleChangeDismissSchema } from '@/utils/validation';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid schedule change ID.', undefined, authCheck.rateLimit));
    }

    const body = await req.json().catch(() => null);
    const parsed = scheduleChangeDismissSchema.safeParse(body);
    if (!parsed.success) {
      return authCheck.finish(
        badRequestError(parsed.error.issues[0]?.message || 'Invalid dismiss payload.', parsed.error.issues, authCheck.rateLimit)
      );
    }

    const { alert, closedEmailId } = dismissScheduleChange(id, { stopTracking: parsed.data?.stopTracking === true });
    return authCheck.finish(
      publicApiJson({ dismissed: true, alert, closedEmailId, counts: countInbox() }, { rateLimit: authCheck.rateLimit })
    );
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return authCheck.finish(
        publicApiError({ status: error.status, code: error.code, message: error.message, rateLimit: authCheck.rateLimit })
      );
    }
    console.error('[PublicAPI] POST /api/v1/inbox/schedule-changes/[id]/dismiss failed:', error);
    return authCheck.finish(internalServerError('Failed to dismiss the schedule change.', authCheck.rateLimit));
  }
}
