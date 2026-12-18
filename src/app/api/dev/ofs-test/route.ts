import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { redactScraperSecrets } from '@/services/providers/openFareScraper';
import { runOfsHealthDiagnostic, runOfsSingleCaseDiagnostic } from '@/services/providers/ofsTester/server';
import { isApiTesterEnabled } from '@/utils/devGate';
import { NO_STORE_HEADERS } from '@/utils/httpHeaders';
import { devOfsTestRequestSchema } from '@/utils/validation';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  if (!isApiTesterEnabled()) {
    return NextResponse.json({ error: 'Not Found' }, { status: 404, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    { error: 'Method Not Allowed. Use POST /api/dev/ofs-test.' },
    { status: 405, headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  if (!isApiTesterEnabled()) {
    return NextResponse.json({ error: 'Not Found' }, { status: 404, headers: NO_STORE_HEADERS });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Malformed JSON request body.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = devOfsTestRequestSchema.safeParse(body);
  if (!parsed.success) {
    const primaryIssue = parsed.error.issues[0];
    const fieldPrefix =
      primaryIssue && primaryIssue.path.length > 0 ? `${primaryIssue.path.join('.')}: ` : '';
    const safeMessage = redactScraperSecrets(
      `${fieldPrefix}${primaryIssue?.message || 'Invalid OFS test request payload.'}`
    );
    return NextResponse.json(
      {
        error: safeMessage,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: redactScraperSecrets(issue.message),
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    if (parsed.data.action === 'health') {
      const healthReport = await runOfsHealthDiagnostic({
        overrides: parsed.data.overrides,
      });
      return NextResponse.json(healthReport, {
        status: 200,
        headers: NO_STORE_HEADERS,
      });
    }

    const scrapeReport = await runOfsSingleCaseDiagnostic({
      testCase: parsed.data.testCase,
      overrides: parsed.data.overrides,
      countUsage: parsed.data.countUsage,
    });
    return NextResponse.json(scrapeReport, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error: any) {
    const safeError = redactScraperSecrets(
      error?.message || 'Unexpected error executing OpenFareScraper diagnostic.'
    );
    console.error('[DevOfsTest API] Execution failed:', safeError);
    return NextResponse.json(
      { error: safeError },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}