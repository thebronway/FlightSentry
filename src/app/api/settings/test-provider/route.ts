import { NextRequest, NextResponse } from 'next/server';
import { settingsDb } from '@/db/settings';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { testProviderKeySchema } from '@/utils/validation';
import { testProviderApiKey } from '@/services/providers/providerKeyTest';
import { redactProviderSecrets } from '@/services/providers/secretRedaction';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = testProviderKeySchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Invalid provider test request.';
      return NextResponse.json({ error: msg }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { provider, apiKey } = parsed.data;
    const stored = settingsDb.get();
    const savedKey =
      provider === 'serpapi'
        ? (stored.serpApiKey || '').trim()
        : (stored.searchApiKey || '').trim();
    const candidateKey = (apiKey || '').trim() || savedKey;

    if (!candidateKey) {
      return NextResponse.json(
        { error: 'Please enter an API key before testing.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await testProviderApiKey(provider, candidateKey);
    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: result.statusCode || 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        provider: result.provider,
        message: result.message,
        searchesLeft: result.searchesLeft ?? null,
        planName: result.planName ?? null,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: redactProviderSecrets(error?.message || 'Failed to verify provider API key') },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}