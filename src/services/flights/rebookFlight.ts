import { flightDb } from '@/db/flights';
import { Flight } from '@/types';
import { FlightServiceError } from './errors';

export interface RebookFlightInput {
  newPrice: number;
  airline?: string | null;
  flightNumber?: string | null;
  origin?: string | null;
  destination?: string | null;
  pnr?: string | null;
  notes?: string | null;
  checkedAt?: string | null;
  requireBooked?: boolean;
}

export interface RebookFlightResult {
  previousPurchasePrice: number;
  newPurchasePrice: number;
  creditClaimed: number;
  flight: Flight;
}

export function rebookFlight(id: number, input: RebookFlightInput): RebookFlightResult {
  const existing = flightDb.getById(id);
  if (!existing) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  if (
    input.requireBooked !== false &&
    existing.status !== 'Booked' &&
    !(existing.purchasePrice && existing.purchasePrice > 0)
  ) {
    throw new FlightServiceError(
      400,
      'bad_request',
      'Rebooking adjustments can only be logged on Booked flights. Convert the flight to Booked first.'
    );
  }

  const previousPurchasePrice = existing.purchasePrice || existing.baselinePrice;
  const creditClaimed = Math.max(0, previousPurchasePrice - input.newPrice);

  let checkedAt: string | null = null;
  if (input.checkedAt) {
    const dt = new Date(input.checkedAt);
    checkedAt = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
  }

  const updated = flightDb.rebook(id, input.newPrice, {
    airline: input.airline || undefined,
    flightNumber: input.flightNumber || undefined,
    origin: input.origin || undefined,
    destination: input.destination || undefined,
    pnr: input.pnr || undefined,
    notes: input.notes !== undefined ? input.notes : undefined,
    checkedAt,
  });

  if (!updated) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  return {
    previousPurchasePrice,
    newPurchasePrice: input.newPrice,
    creditClaimed: Math.round(creditClaimed * 100) / 100,
    flight: updated,
  };
}