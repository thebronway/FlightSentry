import { NextRequest, NextResponse } from 'next/server';
import { cleanupPastFlightsSchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { cleanupPastFlights, FlightServiceError, getPastFlightsSummary } from '@/services/flights';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
};

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const { searchParams } = new URL(req.url);
    const retentionParam = searchParams.get('retentionDays');
    const retentionDays =
      retentionParam !== null && retentionParam.trim() !== '' ? Number(retentionParam) : null;

    const summary = getPastFlightsSummary(retentionDays);
    return NextResponse.json(summary, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE_HEADERS });
    }
    console.error('[CleanupPast API] GET failed:', error);
    return NextResponse.json(
      { error: 'Failed to inspect past flights count' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json();
    const parsed = cleanupPastFlightsSchema.parse(body);
    const result = cleanupPastFlights(parsed);

    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE_HEADERS });
    }
    console.error('[CleanupPast API] POST failed:', error);
    return NextResponse.json(
      { error: error?.errors || error?.message || 'Invalid cleanup request' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}