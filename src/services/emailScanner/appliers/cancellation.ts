import { InboxEmailItem } from '../../../types';
import { inboxEmailsDb } from '../../../db/inboxEmails';
import { flightDb } from '../../../db/flights';
import type { ApplyInboxEmailResult } from '../inboxApplier';

export function applyCancellationEvent(
  emailId: number,
  item: InboxEmailItem
): ApplyInboxEmailResult {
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
  flightDb.delete(deletedFlightId);

  inboxEmailsDb.markApplied(emailId);
  return {
    emailId,
    flightId: deletedFlightId,
    eventType: 'cancellation',
  };
}