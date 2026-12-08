import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { inspectInstanceCustomization } from '@/services/backup';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const state = inspectInstanceCustomization();
    return NextResponse.json(state, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error: any) {
    console.error('[Backup API] Impact inspection failed:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to inspect current instance state' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}