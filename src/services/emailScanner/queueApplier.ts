import { EmailQueueItem, TrackedFlightLeg } from '../../types';
import db from '../../db';
import { emailQueueDb } from '../../db/emailQueue';
import { settingsDb } from '../../db/settings';
import { deriveOperatingPnrFromLegs, parseFlightLegs, serializeFlightLegs } from '../../utils/flightLegs';
import { applyNewBookingEvent } from './appliers/newBooking';
import { applyRebookEvent } from './appliers/rebook';
import { applyScheduleChangeEvent } from './appliers/scheduleChange';
import { applyCancellationEvent } from './appliers/cancellation';

export interface ApplyQueueItemResult {
  queueItemId: number;
  flightId: number;
  eventType: EmailQueueItem['eventType'];
}

export interface BulkApplyQueueResult {
  applied: ApplyQueueItemResult[];
  failed: Array<{ id: number; error: string }>;
}

export type EmailQueueItemOverrides = Partial<
  Omit<
    Pick<
      EmailQueueItem,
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

export function applyEmailQueueItem(
  queueItemId: number,
  overrides?: EmailQueueItemOverrides
): ApplyQueueItemResult {
  const applyTx = db.transaction((): ApplyQueueItemResult => {
    const existing = emailQueueDb.getById(queueItemId);
    if (!existing) {
      throw new Error('Queued email item not found');
    }
    if (existing.status !== 'pending') {
      throw new Error(`Queued email item has already been ${existing.status}`);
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

      const normalizedOverrides: Parameters<typeof emailQueueDb.updateFields>[1] = {
        ...restOverrides,
        ...(serializedOutLegs !== undefined ? { legs: serializedOutLegs } : {}),
        ...(serializedRetLegs !== undefined ? { returnLegs: serializedRetLegs } : {}),
        ...(derivedOperatingPnr !== undefined ? { operatingPnr: derivedOperatingPnr } : {}),
      };
      emailQueueDb.updateFields(queueItemId, normalizedOverrides);
    }

    const item = emailQueueDb.getById(queueItemId)!;
    const settings = settingsDb.get();

    if (item.eventType === 'new_booking') {
      return applyNewBookingEvent(queueItemId, item, settings, overrides?.passengers);
    }
    if (item.eventType === 'rebook') {
      return applyRebookEvent(queueItemId, item);
    }
    if (item.eventType === 'schedule_change') {
      return applyScheduleChangeEvent(queueItemId, item, settings);
    }
    return applyCancellationEvent(queueItemId, item);
  });

  return applyTx();
}

export function applyBulkEmailQueueItems(ids: number[]): BulkApplyQueueResult {
  const applied: ApplyQueueItemResult[] = [];
  const failed: Array<{ id: number; error: string }> = [];

  for (const id of ids) {
    try {
      const res = applyEmailQueueItem(id);
      applied.push(res);
    } catch (err: any) {
      failed.push({
        id,
        error: err?.message || 'Unable to apply queue item',
      });
    }
  }

  return { applied, failed };
}