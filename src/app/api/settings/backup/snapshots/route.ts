import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { DEFAULT_AUTO_SNAPSHOT_RETENTION, listAutoSnapshots } from '@/services/backup';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const snapshots = listAutoSnapshots();
    return NextResponse.json(
      {
        snapshots,
        retentionLimit: DEFAULT_AUTO_SNAPSHOT_RETENTION,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error: any) {
    console.error('[Backup Snapshots API] Failed to list auto-snapshots:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to list pre-migration snapshots' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}