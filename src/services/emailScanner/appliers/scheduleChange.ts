import { InboxEmailItem, Settings } from '../../../types';
import { inboxEmailsDb } from '../../../db/inboxEmails';
import { flightDb } from '../../../db/flights';
import { historyDb } from '../../../db/history';
import { isValidAirlineCode } from '../../../utils/airline';
import { parseFlightLegs, serializeFlightLegs } from '../../../utils/flightLegs';
import { isPointsCurrency } from '../../../utils/format';
import { calculateNextCheck } from '../../../utils/queue';
import { resolveServiceReturnAirports } from '../../flights/returnAirports';
import type { ApplyInboxEmailResult } from '../inboxApplier';

export function applyScheduleChangeEvent(
  emailId: number,
  item: InboxEmailItem,
  settings: Settings
): ApplyInboxEmailResult {
  if (!item.matchedFlightId) {
    throw new Error(
      'No existing tracked flight matched this schedule change. Click "Edit Before Adding" to select the flight to update.'
    );
  }

  const targetFlight = flightDb.getById(item.matchedFlightId);
  if (!targetFlight) {
    throw new Error(
      'The matched tracked flight no longer exists. Click "Edit Before Adding" to choose another flight.'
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
  const updatedDate =
    item.departureDate && /^\d{4}-\d{2}-\d{2}$/.test(item.departureDate)
      ? item.departureDate.trim()
      : targetFlight.departureDate;
  const updatedPnr = item.pnr ? item.pnr.trim().toUpperCase() : targetFlight.pnr;

  const canTrackSpecificFlight = Boolean(
    isValidAirlineCode(updatedCarrier) && updatedFlightNum
  );

  const dateChanged = updatedDate !== targetFlight.departureDate;

  const updatedReturnDate =
    item.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(item.returnDate)
      ? item.returnDate.trim()
      : targetFlight.returnDate;
  const serializedLegs = serializeFlightLegs(item.legs);
  const serializedReturnLegs = serializeFlightLegs(item.returnLegs);
  const updatedOperatingPnr = item.operatingPnr
    ? item.operatingPnr.trim().toUpperCase()
    : targetFlight.operatingPnr ?? null;

  const isRoundTripEvent = item.tripType === 'round_trip';
  const returnAirports = resolveServiceReturnAirports({
    tripType: targetFlight.tripType ?? 'one_way',
    origin: updatedOrigin,
    destination: updatedDest,
    returnOrigin: isRoundTripEvent ? item.returnOrigin ?? null : undefined,
    returnDestination: isRoundTripEvent ? item.returnDestination ?? null : undefined,
    returnLegs: isRoundTripEvent ? parseFlightLegs(item.returnLegs) : null,
    saved: targetFlight,
    singleAirportOnly: true,
  });

  flightDb.update(targetFlight.id, {
    searchMode: canTrackSpecificFlight ? 'FlightNumber' : targetFlight.searchMode,
    airline: updatedCarrier,
    flightNumber: updatedFlightNum || null,
    legs: serializedLegs ?? targetFlight.legs ?? null,
    origin: updatedOrigin,
    destination: updatedDest,
    ...returnAirports,
    departureDate: updatedDate,
    departureTime: item.departureTime || targetFlight.departureTime || null,
    arrivalTime: item.arrivalTime || targetFlight.arrivalTime || null,
    ...(targetFlight.tripType === 'round_trip' || item.tripType === 'round_trip'
      ? {
          returnDate: updatedReturnDate ?? null,
          returnDepartureTime:
            item.returnDepartureTime || targetFlight.returnDepartureTime || null,
          returnArrivalTime: item.returnArrivalTime || targetFlight.returnArrivalTime || null,
          returnAirline:
            item.returnAirline && isValidAirlineCode(item.returnAirline)
              ? item.returnAirline.trim().toUpperCase()
              : targetFlight.returnAirline ?? null,
          returnFlightNumber: item.returnFlightNumber
            ? item.returnFlightNumber.trim().replace(/\D+/g, '')
            : targetFlight.returnFlightNumber ?? null,
          returnLegs: serializedReturnLegs ?? targetFlight.returnLegs ?? null,
        }
      : {}),
    pnr: updatedPnr,
    operatingPnr: updatedOperatingPnr,
  });

  if (dateChanged) {
    const updatedFlight = flightDb.getById(targetFlight.id);
    if (
      updatedFlight &&
      updatedFlight.status !== 'Past' &&
      updatedFlight.isPaused === 0 &&
      updatedFlight.isManual === 0 &&
      !isPointsCurrency(updatedFlight.currency)
    ) {
      const nextCheckAt = calculateNextCheck(updatedFlight, settings);
      flightDb.updateNextCheckAt(updatedFlight.id, nextCheckAt);
    }
  }

  historyDb.insert(
    targetFlight.id,
    targetFlight.currentPrice,
    targetFlight.status === 'Booked' ? 'Booked' : 'Success',
    {
      airline: updatedCarrier,
      flightNumber: updatedFlightNum || null,
      metadata: JSON.stringify({
        milestone: 'Schedule Change Applied',
        source: 'email_scanner',
        accountLabel: item.accountLabel,
        messageId: item.messageId || null,
        emailSubject: item.emailSubject || null,
        departureDate: updatedDate,
        departureTime: item.departureTime || null,
        arrivalTime: item.arrivalTime || null,
      }),
      sourceUsed: 'Email Scanner',
    }
  );

  inboxEmailsDb.markApplied(emailId);
  return {
    emailId,
    flightId: targetFlight.id,
    eventType: 'schedule_change',
  };
}