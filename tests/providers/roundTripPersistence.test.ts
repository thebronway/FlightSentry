import { describe, it, expect } from 'vitest';
import type { Flight, PriceHistory, RouteItinerary } from '@/types';
import { matchAndFilterItineraries } from '@/services/providers/itineraryMatcher';
import { ensureItineraryIncluded, ensureStopCategoryRepresentation, filterItinerariesBySearchPreferences, hasRouteAlternatives, isNonstopItinerary, selectDiverseItineraries } from '@/utils/routeIntelligence';

const base: RouteItinerary = {
  airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', price: 700,
  departureTime: '2027-03-01 08:00', arrivalTime: '2027-03-01 20:00', stops: 0, isNonstop: true,
  returnAirline: 'BA', returnFlightNumber: '177', returnOrigin: 'LHR', returnDestination: 'JFK',
  returnDepartureTime: '2027-03-08 13:00', returnArrivalTime: '2027-03-08 16:00', returnStops: 0, returnIsNonstop: true,
};
const viaDub: RouteItinerary = {
  ...base, returnAirline: 'EI', returnFlightNumber: '105', returnDepartureTime: '2027-03-08 10:00',
  returnStops: 1, returnIsNonstop: false, returnLayoverAirports: ['DUB'], returnMaxLayoverMinutes: 300,
};
const redeye: RouteItinerary = { ...base, returnFlightNumber: '183', returnDepartureTime: '2027-03-08 22:30', returnArrivalTime: '2027-03-09 01:30' };
const outboundOnly: RouteItinerary = { airline: 'BA', flightNumber: '112', price: 650, departureTime: '2027-03-01 09:00', stops: 0, isNonstop: true };
const all = [base, viaDub, redeye, outboundOnly];
const ids = (list?: RouteItinerary[]) => (list || []).map((it) => it.returnFlightNumber || 'none').sort();

const watch = {
  id: 1, searchMode: 'Route', tripType: 'round_trip', origin: 'JFK', destination: 'LHR',
  departureDate: '2027-03-01', returnDate: '2027-03-08', airline: 'ALL', monitorRouteAlternatives: 0, noRedeye: 0,
} as Flight;
const specific = { ...watch, searchMode: 'FlightNumber', airline: 'BA', flightNumber: '178', returnAirline: 'EI', returnFlightNumber: '105' } as Flight;
const run = (flight: Flight, list = all) => matchAndFilterItineraries(flight, list, { providerLabel: 'Test' });

describe('round-trip return slices', () => {
  it('keeps options that differ only on the return flight', () => {
    expect(selectDiverseItineraries([base, viaDub, { ...base }], 10)).toHaveLength(2);
    expect(ensureStopCategoryRepresentation([base, viaDub, { ...base }], 10)).toHaveLength(2);
  });

  it('applies stops, hub, layover, and redeye rules to the return and keeps unknown returns', () => {
    const filter = (prefs: object) => ids(filterItinerariesBySearchPreferences(all, prefs));
    expect(filter({ maxStops: 0 })).toEqual(['177', '183', 'none']);
    expect(filter({ excludedConnectingAirports: 'dub' })).toEqual(['177', '183', 'none']);
    expect(filter({ maxLayoverMinutes: 120 })).toEqual(['177', '183', 'none']);
    expect(filter({ noRedeye: 1 })).toEqual(['105', '177', 'none']);
    expect(isNonstopItinerary(viaDub)).toBe(false);
  });

  it('applies airline lists to the return carrier', () => {
    expect(ids(run({ ...watch, includedAirlines: 'BA' }).itineraries)).toEqual(['177', '183', 'none']);
    expect(ids(run({ ...watch, excludedAirlines: 'EI' }).itineraries)).toEqual(['177', '183', 'none']);
  });

  it('prices a nonstop watch from options that are nonstop both ways', () => {
    const result = run({ ...watch, maxStops: 0 }, [{ ...viaDub, price: 500 }, base]);
    expect(result.price).toBe(700);
    expect(result.itineraries).toHaveLength(2);
  });
});

describe('matched itinerary persistence', () => {
  it('stores the paired itinerary on specific-flight checks without alternatives', () => {
    const result = run(specific);
    expect(result.itineraries).toEqual([viaDub]);
    expect(result.matchedItinerary).toBe(viaDub);
  });

  it('keeps the tracked flight when preferences or trimming would drop it', () => {
    const result = run({ ...specific, monitorRouteAlternatives: 1, excludedAirlines: 'EI' });
    expect(result.itineraries).toContain(viaDub);

    const expensive = { ...viaDub, price: 2000 };
    const trimmed = ensureStopCategoryRepresentation([{ ...viaDub, price: 400 }, expensive], 1);
    expect(trimmed).not.toContain(expensive);
    expect(ensureItineraryIncluded(trimmed, expensive)).toContain(expensive);
  });

  it('does not treat a lone stored flight or a booking milestone as route alternatives', () => {
    const rec = (metadata: unknown) => ({ metadata: JSON.stringify(metadata) }) as PriceHistory;
    expect(hasRouteAlternatives(specific, [rec([viaDub]), rec({ milestone: 'Purchased Flight' })])).toBe(false);
    expect(hasRouteAlternatives(specific, [rec([viaDub, base])])).toBe(true);
    expect(hasRouteAlternatives(watch, [])).toBe(true);
  });
});
