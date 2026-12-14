import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, runLiveFlightCheck } from '@/services/flights';
import { parsePositiveIntParam, parseSearchTokenHeader, SEARCH_TOKEN_HEADER } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json({ error: 'Invalid flight ID' }, { status: 400 });
    }
    const searchToken = parseSearchTokenHeader(req.headers.get(SEARCH_TOKEN_HEADER));
    const result = await runLiveFlightCheck(id, 'web', { searchToken });

    if (result.success) {
      return NextResponse.json({
        success: true,
        price: result.price,
        nextCheckAt: result.nextCheckAt,
        degradedFilters: result.degradedFilters,
      });
    }

    return NextResponse.json({
      success: false,
      status: result.status,
      degradedFilters: result.degradedFilters,
    });
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error in manual check:', error);
    return NextResponse.json({ error: 'Check failed' }, { status: 500 });
  }
}