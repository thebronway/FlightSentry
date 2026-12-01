import { NextRequest, NextResponse } from 'next/server';
import { historyDb } from '@/db/history';
import { manualPriceEntrySchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, logManualHistoryEntry } from '@/services/flights';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { flightId: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const flightId = parseInt(params.flightId, 10);
    const history = historyDb.getByFlightId(flightId);
    return NextResponse.json(history);
  } catch (error) {
    console.error('Error fetching history:', error);
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { flightId: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const flightId = parseInt(params.flightId, 10);
    const body = await req.json();
    const parsed = manualPriceEntrySchema.parse(body);

    const result = logManualHistoryEntry(flightId, parsed);

    return NextResponse.json(
      {
        success: true,
        ...(result.type === 'rebook' ? { type: 'rebook' } : {}),
        flight: result.flight,
        history: result.history,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error adding manual price entry:', error);
    return NextResponse.json(
      { error: error.errors?.[0]?.message || error.message || 'Invalid manual price input' },
      { status: 400 }
    );
  }
}