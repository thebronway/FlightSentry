import { NextRequest, NextResponse } from 'next/server';
import { authDb } from '@/db/auth';
import { SESSION_COOKIE_NAME, clearSessionCookie, verifySignedSessionToken } from '@/services/auth/session';
import { validateInternalMutationRequest } from '@/services/auth/apiGuard';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const csrfResponse = validateInternalMutationRequest(req);
  if (csrfResponse) return csrfResponse;

  try {
    const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const verified = verifySignedSessionToken(cookieToken);
    if (verified) {
      authDb.revokeSession(verified.sessionId);
    }

    const response = NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    clearSessionCookie(req, response);
    return response;
  } catch (error) {
    console.error('[Auth] Logout error:', error);
    const response = NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    clearSessionCookie(req, response);
    return response;
  }
}