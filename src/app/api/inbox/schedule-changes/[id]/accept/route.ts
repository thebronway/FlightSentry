import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError } from '@/services/flights';
import { NO_STORE_HEADERS, parsePositiveIntParam } from '@/utils/httpHeaders';
import { scheduleAlertAcceptSchema } from '@/utils/validation';
import { acceptScheduleChange, countInbox } from '@/services/inbox';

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
        { error: 'Invalid schedule change ID' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = scheduleAlertAcceptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid accept request' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = acceptScheduleChange(id, parsed.data ?? null);
    return NextResponse.json({ ...result, counts: countInbox() }, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error('[Inbox API] Error accepting a schedule change:', error);
    return NextResponse.json(
      { error: 'Failed to accept the schedule change' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
