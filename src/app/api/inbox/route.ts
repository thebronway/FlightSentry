import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { getInboxContents } from '@/services/inbox';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    return NextResponse.json(getInboxContents(), { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('[Inbox API] Error loading the Inbox:', error);
    return NextResponse.json({ error: 'Failed to load the Inbox' }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
