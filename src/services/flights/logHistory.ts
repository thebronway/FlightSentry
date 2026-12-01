import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { expandAlliancesToAirlines } from '@/utils/airlineThemes';
import { Flight, PriceHistory } from '@/types';
import { FlightServiceError } from './errors';
import { rebookFlight } from './rebookFlight';

export interface LogManualHistoryInput {
  price: number;
  date?: string;
  airline: string;
  flightNumber?: string | null;
  origin?: string | null;
  destination?: string | null;
  isRebook?: boolean;
  pnr?: string | null;
  notes?: string | null;
}

export interface LogManualHistoryResult {
  type: 'rebook' | 'manual';
  directMatch: boolean;
  flight: Flight;
  history: PriceHistory[];
}

export function logManualHistoryEntry(
  flightId: number,
  input: LogManualHistoryInput
): LogManualHistoryResult {
  const flight = flightDb.getById(flightId);
  if (!flight) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  let checkedAt: string;
  if (input.date) {
    const parsedDate = new Date(input.date);
    checkedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();
  } else {
    checkedAt = new Date().toISOString();
  }

  const cleanAirline = input.airline.trim().toUpperCase();
  const cleanFlightNumber = input.flightNumber ? input.flightNumber.trim() : null;

  if (input.isRebook) {
    const rebookResult = rebookFlight(flightId, {
      newPrice: input.price,
      airline: cleanAirline,
      flightNumber: cleanFlightNumber,
      origin: input.origin ? input.origin.trim().toUpperCase() : null,
      destination: input.destination ? input.destination.trim().toUpperCase() : null,
      pnr: input.pnr || flight.pnr,
      notes: input.notes !== undefined ? input.notes : flight.notes,
      checkedAt,
      requireBooked: false,
    });

    return {
      type: 'rebook',
      directMatch: true,
      flight: rebookResult.flight,
      history: historyDb.getByFlightId(flightId),
    };
  }

  const flightAirline = (flight.airline || '').trim().toUpperCase();
  const flightNum = (flight.flightNumber || '').trim();
  const allowedCarriers = expandAlliancesToAirlines(flight.includedAirlines);
  const excludedCarriers = expandAlliancesToAirlines(flight.excludedAirlines);

  const isRouteCarrierMatch = flightAirline
    ? cleanAirline === flightAirline
    : allowedCarriers.length > 0
    ? allowedCarriers.includes(cleanAirline)
    : !excludedCarriers.includes(cleanAirline);

  const isSameCarrier = cleanAirline === flightAirline;
  const isSameFlightNumber = (cleanFlightNumber || '') === flightNum;
  const isDirectMatch =
    flight.searchMode === 'Route' ? isRouteCarrierMatch : isSameCarrier && isSameFlightNumber;

  const itineraryPayload = [
    {
      airline: cleanAirline,
      flightNumber: cleanFlightNumber || undefined,
      origin: input.origin ? input.origin.trim().toUpperCase() : flight.origin || undefined,
      destination: input.destination
        ? input.destination.trim().toUpperCase()
        : flight.destination || undefined,
      price: input.price,
    },
  ];

  db.transaction(() => {
    if (isDirectMatch) {
      historyDb.insert(flightId, input.price, 'Success', {
        airline: cleanAirline,
        flightNumber: cleanFlightNumber || flight.flightNumber,
        metadata: flight.searchMode === 'Route' ? JSON.stringify(itineraryPayload) : null,
        sourceUsed: 'manual',
        checkedAt,
      });

      const currentLatestTime = flight.updatedAt ? new Date(flight.updatedAt).getTime() : 0;
      if (new Date(checkedAt).getTime() >= currentLatestTime) {
        flightDb.updatePrice(flightId, input.price);
      }
    } else {
      historyDb.insert(flightId, input.price, 'Success', {
        airline: cleanAirline,
        flightNumber: cleanFlightNumber,
        metadata: JSON.stringify(itineraryPayload),
        sourceUsed: 'manual',
        checkedAt,
      });
    }
  })();

  return {
    type: 'manual',
    directMatch: isDirectMatch,
    flight: flightDb.getById(flightId)!,
    history: historyDb.getByFlightId(flightId),
  };
}