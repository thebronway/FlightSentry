import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { countInbox } from '@/services/inbox';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

/** The navbar badge polls this, so it returns counts only. */
export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    return NextResponse.json({ counts: countInbox() }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('[Inbox API] Error counting Inbox items:', error);
    return NextResponse.json({ error: 'Failed to count Inbox items' }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
