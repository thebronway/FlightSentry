import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { listPendingScheduleAlerts } from '@/services/flights';
import { internalServerError, publicApiJson } from '@/services/publicApi/response';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  try {
    const alerts = listPendingScheduleAlerts();
    return authCheck.finish(
      publicApiJson({ alerts, pendingCount: alerts.length }, { rateLimit: authCheck.rateLimit })
    );
  } catch (error) {
    console.error('[PublicAPI] GET /api/v1/schedule-alerts failed:', error);
    return authCheck.finish(internalServerError('Failed to list schedule change alerts.', authCheck.rateLimit));
  }
}
