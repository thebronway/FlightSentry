import { NextRequest, NextResponse } from 'next/server';
import { flightDb } from '@/db/flights';
import { flightSchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { createFlight, FlightServiceError } from '@/services/flights';
import { parseSearchTokenHeader, SEARCH_TOKEN_HEADER } from '@/utils/httpHeaders';
import { FlightStatus } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const flights = flightDb.getAll();
    return NextResponse.json(flights);
  } catch (error) {
    console.error('Error fetching flights:', error);
    return NextResponse.json({ error: 'Failed to fetch flights' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json();
    const parsed = flightSchema.parse(body);

    const requestedStatus: FlightStatus | undefined =
      body.status === 'Booked' || body.status === 'Watching'
        ? body.status
        : undefined;

    const searchToken = parseSearchTokenHeader(req.headers.get(SEARCH_TOKEN_HEADER));
    const { flight } = await createFlight({
      ...parsed,
      status: requestedStatus,
      isPaused: body.isPaused === 1 ? 1 : parsed.isPaused,
      runInitialCheck: true,
      searchToken,
    });

    return NextResponse.json(flight, { status: 201 });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error creating flight:', error);
    return NextResponse.json({ error: error.errors || error.message || 'Invalid input' }, { status: 400 });
  }
}