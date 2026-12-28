import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, listFlightScheduleAlerts } from '@/services/flights';
import { NO_STORE_HEADERS, parsePositiveIntParam } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json(
        { error: 'Invalid flight ID' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { alerts, relatedEmailId } = listFlightScheduleAlerts(id);
    return NextResponse.json({ scheduleChanges: alerts, relatedEmailId }, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error('[Flights API] Error listing schedule changes:', error);
    return NextResponse.json(
      { error: 'Failed to load schedule changes' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
