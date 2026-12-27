import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { acceptScheduleAlert, FlightServiceError } from '@/services/flights';
import { badRequestError, internalServerError, publicApiError, publicApiJson } from '@/services/publicApi/response';
import { parsePositiveIntParam } from '@/utils/httpHeaders';
import { scheduleAlertAcceptSchema } from '@/utils/validation';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requirePublicApiAuth(req, 'write');
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return authCheck.finish(badRequestError('Invalid schedule change alert ID.', undefined, authCheck.rateLimit));
    }

    const body = await req.json().catch(() => null);
    const parsed = scheduleAlertAcceptSchema.safeParse(body);
    if (!parsed.success) {
      return authCheck.finish(
        badRequestError(
          parsed.error.issues[0]?.message || 'Invalid accept payload.',
          parsed.error.issues,
          authCheck.rateLimit
        )
      );
    }

    const { alert, flight } = acceptScheduleAlert(id, parsed.data ?? null);
    return authCheck.finish(
      publicApiJson(
        { accepted: true, alert, flightId: flight.id, airline: flight.airline, flightNumber: flight.flightNumber },
        { rateLimit: authCheck.rateLimit }
      )
    );
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return authCheck.finish(
        publicApiError({ status: error.status, code: error.code, message: error.message, rateLimit: authCheck.rateLimit })
      );
    }
    console.error('[PublicAPI] POST /api/v1/schedule-alerts/[id]/accept failed:', error);
    return authCheck.finish(internalServerError('Failed to accept schedule change alert.', authCheck.rateLimit));
  }
}
