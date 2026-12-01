import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { FlightServiceError, runLiveFlightCheck } from '@/services/flights';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    const result = await runLiveFlightCheck(id, 'web');

    if (result.success) {
      return NextResponse.json({
        success: true,
        price: result.price,
        nextCheckAt: result.nextCheckAt,
      });
    }

    return NextResponse.json({ success: false, status: result.status });
  } catch (error) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error in manual check:', error);
    return NextResponse.json({ error: 'Check failed' }, { status: 500 });
  }
}