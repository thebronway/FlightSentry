import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, dismissScheduleAlert } from '@/services/flights';
import { NO_STORE_HEADERS, parsePositiveIntParam } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json(
        { error: 'Invalid alert ID' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = dismissScheduleAlert(id);
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error('[Schedule Alerts API] Error trying to dismiss alert:', error);
    return NextResponse.json(
      { error: 'Failed to dismiss schedule change alert' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
