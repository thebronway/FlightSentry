import { NextRequest, NextResponse } from 'next/server';
import { flightSchema, flightStatusSchema } from '@/utils/validation';
import { requireApiAuth } from '@/services/auth/apiGuard';
import { deleteFlight, FlightServiceError, updateFlight, updateFlightStatus } from '@/services/flights';
import { FlightStatus } from '@/types';

export const dynamic = 'force-dynamic';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    const body = await req.json();
    const parsed = flightSchema.parse(body);

    const isBooked = Boolean((parsed.purchasePrice && parsed.purchasePrice > 0) || parsed.pnr);
    const requestedStatus: FlightStatus | undefined =
      body.status === 'Paused' || body.status === 'Past' || body.status === 'Booked' || body.status === 'Watching'
        ? body.status
        : body.status === 'Upcoming'
        ? (isBooked ? 'Booked' : 'Watching')
        : undefined;

    const updated = updateFlight(
      id,
      {
        ...parsed,
        ...(requestedStatus ? { status: requestedStatus } : {}),
      },
      { mode: 'replace' }
    );

    return NextResponse.json(updated);
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error updating flight:', error);
    return NextResponse.json({ error: error.errors || error.message || 'Invalid input' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    const body = await req.json();
    const parsed = flightStatusSchema.parse(body);

    const status = updateFlightStatus(id, parsed.status);
    return NextResponse.json({ success: true, status });
  } catch (error: any) {
    if (error instanceof FlightServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: error.errors || 'Invalid input' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    deleteFlight(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting flight:', error);
    return NextResponse.json({ error: 'Failed to delete flight' }, { status: 500 });
  }
}