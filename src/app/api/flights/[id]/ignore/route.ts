import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, updateFlightIgnoredItineraries } from '@/services/flights';
import { NO_STORE_HEADERS, parsePositiveIntParam } from '@/utils/httpHeaders';
import { flightIgnoreActionSchema } from '@/utils/validation';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json(
        { error: 'Invalid flight ID' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = flightIgnoreActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid ignore request' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = updateFlightIgnoredItineraries(id, parsed.data);
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS }
      );
    }
    console.error('[Flights Ignore API] Error updating ignored itineraries:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update ignored flights' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}