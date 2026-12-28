import { NextRequest } from 'next/server';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { getInboxContents } from '@/services/inbox';
import { internalServerError, publicApiJson } from '@/services/publicApi/response';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  try {
    return authCheck.finish(publicApiJson(getInboxContents(), { rateLimit: authCheck.rateLimit }));
  } catch (error) {
    console.error('[PublicAPI] GET /api/v1/inbox failed:', error);
    return authCheck.finish(internalServerError('Failed to load the Inbox.', authCheck.rateLimit));
  }
}
