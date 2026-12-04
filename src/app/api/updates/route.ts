import { NextRequest, NextResponse } from 'next/server';
import { getUpdateBannerStatus, syncGitHubMetadata } from '@/services/githubSync';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const status = await getUpdateBannerStatus({ triggerBackgroundRefresh: true });
    return NextResponse.json(status, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ error: 'Failed to read update status' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    await syncGitHubMetadata({ force: true });
    const status = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
    return NextResponse.json(status, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ error: 'Failed to check for updates' }, { status: 500 });
  }
}