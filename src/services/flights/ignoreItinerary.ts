import db from '@/db';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { Flight, IgnoredItineraryRule } from '@/types';
import { addIgnoredRule, parseIgnoredItineraries, projectHistoryExcludingIgnored, removeIgnoredRule } from '@/utils/ignoredItineraries';
import { FlightServiceError } from './errors';

export type IgnoreItineraryMutationInput =
  | { action: 'add'; rule: Partial<IgnoredItineraryRule> }
  | { action: 'remove'; rule: Partial<IgnoredItineraryRule> }
  | { action: 'clear' };

export interface IgnoreItineraryMutationResult {
  flight: Flight;
  ignoredItineraries: IgnoredItineraryRule[];
}

export function updateFlightIgnoredItineraries(
  flightId: number,
  input: IgnoreItineraryMutationInput
): IgnoreItineraryMutationResult {
  const existing = flightDb.getById(flightId);
  if (!existing) {
    throw new FlightServiceError(404, 'not_found', 'Flight not found.');
  }

  let nextRules: IgnoredItineraryRule[];
  if (input.action === 'clear') {
    nextRules = [];
  } else if (input.action === 'add') {
    nextRules = addIgnoredRule(existing.ignoredItineraries, input.rule);
  } else {
    nextRules = removeIgnoredRule(existing.ignoredItineraries, input.rule);
  }

  const serialized = JSON.stringify(nextRules);

  db.transaction(() => {
    const patch: Partial<Flight> = {
      ignoredItineraries: serialized,
    };

    // For Route watches, immediately recalculate currentPrice from the latest non-ignored check
    if (existing.searchMode === 'Route') {
      const rawHistory = historyDb.getByFlightId(flightId);
      const projected = projectHistoryExcludingIgnored(rawHistory, nextRules, {
        origin: existing.origin,
        destination: existing.destination,
      });
      const latestSuccess = projected.find(
        (h) => h.status === 'Success' && typeof h.price === 'number' && h.price > 0
      );
      if (latestSuccess) {
        patch.currentPrice = latestSuccess.price;
      }
    }

    flightDb.update(flightId, patch);
  })();

  const updatedFlight = flightDb.getById(flightId)!;
  return {
    flight: updatedFlight,
    ignoredItineraries: parseIgnoredItineraries(updatedFlight.ignoredItineraries),
  };
}