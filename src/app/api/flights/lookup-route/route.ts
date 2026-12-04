import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, lookupAndLogFlightRoute } from '@/services/flights';
import { parseSearchTokenHeader, SEARCH_TOKEN_HEADER } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json();
    const searchToken = parseSearchTokenHeader(req.headers.get(SEARCH_TOKEN_HEADER));
    const output = await lookupAndLogFlightRoute({
      airline: body.airline,
      flightNumber: body.flightNumber,
      departureDate: body.departureDate,
      searchToken,
    });
    return NextResponse.json(output.result);
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    console.error('[RouteLookup API] Unhandled exception:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Route lookup failed' },
      { status: 500 }
    );
  }
}