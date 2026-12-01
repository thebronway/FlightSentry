import { EmailQueueItem } from '../../../types';
import { emailQueueDb } from '../../../db/emailQueue';
import { flightDb } from '../../../db/flights';
import { historyDb } from '../../../db/history';
import type { ApplyQueueItemResult } from '../queueApplier';

export function applyCancellationEvent(
  queueItemId: number,
  item: EmailQueueItem
): ApplyQueueItemResult {
  if (!item.matchedFlightId) {
    throw new Error(
      'No existing tracked flight matched this cancellation notice. Select the flight to delete or deny this notice.'
    );
  }

  const targetFlight = flightDb.getById(item.matchedFlightId);
  if (!targetFlight) {
    throw new Error(
      'The matched tracked flight no longer exists. Select another flight to delete or deny this notice.'
    );
  }

  const deletedFlightId = targetFlight.id;
  historyDb.deleteByFlightId(deletedFlightId);
  flightDb.delete(deletedFlightId);

  emailQueueDb.markApplied(queueItemId);
  return {
    queueItemId,
    flightId: deletedFlightId,
    eventType: 'cancellation',
  };
}