import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { FlightServiceError } from './errors';

export function deleteFlight(id: number, options?: { requireExisting?: boolean }): void {
  if (options?.requireExisting) {
    const existing = flightDb.getById(id);
    if (!existing) {
      throw new FlightServiceError(404, 'not_found', 'Flight not found.');
    }
  }

  db.transaction(() => {
    historyDb.deleteByFlightId(id);
    flightDb.delete(id);
  })();
}