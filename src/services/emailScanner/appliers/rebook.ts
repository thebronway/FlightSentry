import { EmailQueueItem } from '../../../types';
import { emailQueueDb } from '../../../db/emailQueue';
import { flightDb } from '../../../db/flights';
import { isValidAirlineCode } from '../../../utils/airline';
import { extractIsoDatePrefix } from '../../../utils/date';
import type { ApplyQueueItemResult } from '../queueApplier';

export function applyRebookEvent(
  queueItemId: number,
  item: EmailQueueItem
): ApplyQueueItemResult {
  if (!item.matchedFlightId) {
    throw new Error(
      'No existing booked flight matched this rebook. Click "Edit Before Applying" to select the flight to rebook.'
    );
  }

  const targetFlight = flightDb.getById(item.matchedFlightId);
  if (!targetFlight) {
    throw new Error(
      'The matched tracked flight no longer exists. Click "Edit Before Applying" to choose another flight.'
    );
  }

  if (typeof item.price !== 'number' || Number.isNaN(item.price) || item.price <= 0) {
    throw new Error(
      'A new rebooked price or points cost is required to log rebook savings. Click "Edit Before Applying" to enter it.'
    );
  }

  const updatedCarrier =
    item.airline && isValidAirlineCode(item.airline)
      ? item.airline.trim().toUpperCase()
      : targetFlight.airline;
  const updatedFlightNum = item.flightNumber
    ? item.flightNumber.trim().replace(/\D+/g, '')
    : targetFlight.flightNumber;
  const updatedOrigin =
    item.origin && /^[A-Z]{3}$/.test(item.origin)
      ? item.origin.trim().toUpperCase()
      : targetFlight.origin;
  const updatedDest =
    item.destination && /^[A-Z]{3}$/.test(item.destination)
      ? item.destination.trim().toUpperCase()
      : targetFlight.destination;
  const updatedPnr = item.pnr ? item.pnr.trim().toUpperCase() : targetFlight.pnr;

  const txDatePrefix = extractIsoDatePrefix(item.transactionDate);
  const checkedAt = txDatePrefix
    ? new Date(`${txDatePrefix}T12:00:00.000Z`).toISOString()
    : item.emailDate && !Number.isNaN(new Date(item.emailDate).getTime())
    ? new Date(item.emailDate).toISOString()
    : new Date().toISOString();

  flightDb.rebook(targetFlight.id, item.price, {
    airline: updatedCarrier,
    flightNumber: updatedFlightNum || null,
    origin: updatedOrigin,
    destination: updatedDest,
    pnr: updatedPnr,
    checkedAt,
  });

  if (item.departureTime || item.arrivalTime) {
    flightDb.updateScheduleTimes(
      targetFlight.id,
      item.departureTime,
      item.arrivalTime
    );
  }

  for (const pendingItem of emailQueueDb.listPending()) {
    if (
      pendingItem.id !== queueItemId &&
      pendingItem.eventType === 'cancellation' &&
      pendingItem.matchedFlightId === targetFlight.id
    ) {
      emailQueueDb.markDenied(pendingItem.id);
    }
  }

  emailQueueDb.markApplied(queueItemId);
  return {
    queueItemId,
    flightId: targetFlight.id,
    eventType: 'rebook',
  };
}