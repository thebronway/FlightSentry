import { NextRequest, NextResponse } from 'next/server';
import { publicFlightConvertSchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { convertFlight, FlightServiceError } from '@/services/flights';
import { parsePositiveIntParam } from '@/utils/httpHeaders';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parsePositiveIntParam(params.id);
    if (!id) {
      return NextResponse.json({ error: 'Invalid flight ID' }, { status: 400 });
    }
    const body = await req.json();
    const parsed = publicFlightConvertSchema.parse(body);

    const updated = convertFlight(id, parsed);
    return NextResponse.json(updated);
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error converting flight to booked:', error);
    return NextResponse.json(
      { error: error.errors?.[0]?.message || error.message || 'Invalid input' },
      { status: 400 }
    );
  }
}