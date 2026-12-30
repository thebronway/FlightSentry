import { InboxEmailItem, TrackedFlightLeg } from '../../types';
import db from '../../db';
import { inboxEmailsDb } from '../../db/inboxEmails';
import { settingsDb } from '../../db/settings';
import { deriveOperatingPnrFromLegs, parseFlightLegs, serializeFlightLegs } from '../../utils/flightLegs';
import { applyNewBookingEvent } from './appliers/newBooking';
import { applyRebookEvent } from './appliers/rebook';
import { applyScheduleChangeEvent } from './appliers/scheduleChange';
import { applyCancellationEvent } from './appliers/cancellation';

export interface ApplyInboxEmailResult {
  emailId: number;
  flightId: number;
  eventType: InboxEmailItem['eventType'];
}

export interface BulkApplyInboxEmailsResult {
  applied: ApplyInboxEmailResult[];
  failed: Array<{ id: number; error: string }>;
}

export type InboxEmailOverrides = Partial<
  Omit<
    Pick<
      InboxEmailItem,
      | 'eventType'
      | 'pnr'
      | 'operatingPnr'
      | 'airline'
      | 'flightNumber'
      | 'legs'
      | 'origin'
      | 'destination'
      | 'tripType'
      | 'departureDate'
      | 'departureTime'
      | 'arrivalTime'
      | 'returnDate'
      | 'returnDepartureTime'
      | 'returnArrivalTime'
      | 'returnAirline'
      | 'returnFlightNumber'
      | 'returnLegs'
      | 'returnOrigin'
      | 'returnDestination'
      | 'cabinClass'
      | 'fareTier'
      | 'price'
      | 'nonFareExtrasAmount'
      | 'currency'
      | 'isPoints'
      | 'taxesAmount'
      | 'taxesCurrency'
      | 'transactionDate'
      | 'matchedFlightId'
    >,
    'legs' | 'returnLegs'
  > & {
    legs?: string | TrackedFlightLeg[] | null;
    returnLegs?: string | TrackedFlightLeg[] | null;
    /** Used only when the booking creates a new flight; matched flights keep their own count. */
    passengers?: number;
  }
>;

export function applyInboxEmail(
  emailId: number,
  overrides?: InboxEmailOverrides
): ApplyInboxEmailResult {
  const applyTx = db.transaction((): ApplyInboxEmailResult => {
    const existing = inboxEmailsDb.getById(emailId);
    if (!existing) {
      throw new Error('Inbox email not found');
    }
    if (existing.status !== 'pending') {
      throw new Error(`This Inbox email has already been ${existing.status}`);
    }

    if (overrides && Object.keys(overrides).length > 0) {
      const { legs, returnLegs, passengers: _passengers, ...restOverrides } = overrides;
      const serializedOutLegs = legs !== undefined ? serializeFlightLegs(legs) : undefined;
      const serializedRetLegs =
        returnLegs !== undefined ? serializeFlightLegs(returnLegs) : undefined;
      const effectivePnr =
        restOverrides.pnr !== undefined ? restOverrides.pnr : existing.pnr;
      const effectiveOutLegsStr =
        serializedOutLegs !== undefined ? serializedOutLegs : existing.legs;
      const effectiveRetLegsStr =
        serializedRetLegs !== undefined ? serializedRetLegs : existing.returnLegs;
      const hasMultiLeg = Boolean(effectiveOutLegsStr || effectiveRetLegsStr);
      const derivedOperatingPnr =
        restOverrides.operatingPnr === undefined &&
        (legs !== undefined || returnLegs !== undefined) &&
        hasMultiLeg
          ? deriveOperatingPnrFromLegs(
              parseFlightLegs(effectiveOutLegsStr),
              parseFlightLegs(effectiveRetLegsStr),
              effectivePnr
            )
          : undefined;

      const normalizedOverrides: Parameters<typeof inboxEmailsDb.updateFields>[1] = {
        ...restOverrides,
        ...(serializedOutLegs !== undefined ? { legs: serializedOutLegs } : {}),
        ...(serializedRetLegs !== undefined ? { returnLegs: serializedRetLegs } : {}),
        ...(derivedOperatingPnr !== undefined ? { operatingPnr: derivedOperatingPnr } : {}),
      };
      inboxEmailsDb.updateFields(emailId, normalizedOverrides);
    }

    const item = inboxEmailsDb.getById(emailId)!;
    const settings = settingsDb.get();

    if (item.eventType === 'new_booking') {
      return applyNewBookingEvent(emailId, item, settings, overrides?.passengers);
    }
    if (item.eventType === 'rebook') {
      return applyRebookEvent(emailId, item);
    }
    if (item.eventType === 'schedule_change') {
      return applyScheduleChangeEvent(emailId, item, settings);
    }
    return applyCancellationEvent(emailId, item);
  });

  return applyTx();
}
