import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { listPendingScheduleAlerts } from '@/services/flights';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const alerts = listPendingScheduleAlerts();
    return NextResponse.json({ alerts, pendingCount: alerts.length }, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    console.error('[Schedule Alerts API] Error listing alerts:', error);
    return NextResponse.json(
      { error: 'Failed to load schedule change alerts' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
