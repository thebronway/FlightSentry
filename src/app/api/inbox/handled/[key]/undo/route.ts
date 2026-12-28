import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError } from '@/services/flights';
import { countInbox, undoInboxAction } from '@/services/inbox';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { key: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => null);
    const result = undoInboxAction(params.key, { deleteFlight: body?.deleteFlight === true });
    return NextResponse.json({ ...result, counts: countInbox() }, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error('[Inbox API] Error undoing an Inbox action:', error);
    return NextResponse.json(
      { error: 'Failed to undo this Inbox item' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
