export type PriceTrend = 'drop' | 'rise' | 'flat' | 'volatile';
export type CheckEvent = 'SoldOut' | 'Error' | 'RateLimited' | 'degraded' | 'estimated' | 'missingAirlinePrices' | 'missingTrips';

export interface TestScenario {
  note: string;
  route: string;
  status: 'Watching' | 'Booked' | 'Past';
  departIn: number; // Days from today; negative for past flights
  airline?: string; // Set for a specific flight, omitted for a route watch
  returnAfter?: number; // Days between departure and return; set for round trips
  connecting?: boolean;
  bookedDaysBefore?: number; // Days before the last check that the flight was booked
  rebooked?: boolean;
  entry?: 'manual' | 'points';
  trend?: PriceTrend;
  span?: number; // Days of price history
  events?: CheckEvent[];
  ignoreCheapest?: boolean;
  fields?: Record<string, string | number | null>;
}

const routeWatches: TestScenario[] = [
  { note: 'Route watch, price dropping', route: 'JFK-LAX', status: 'Watching', departIn: 45, trend: 'drop' },
  { note: 'Route watch, price rising', route: 'DCA-ORD', status: 'Watching', departIn: 30, trend: 'rise' },
  { note: 'Route watch, large price swings', route: 'BOS-MIA', status: 'Watching', departIn: 75, trend: 'volatile', span: 150 },
  { note: 'Route watch, stable price', route: 'SEA-DEN', status: 'Watching', departIn: 60 },
  { note: 'Route watch, leaving tomorrow', route: 'ATL-DEN', status: 'Watching', departIn: 1, trend: 'rise' },
  { note: 'Route watch, almost a year away', route: 'LAX-HNL', status: 'Watching', departIn: 320, span: 40 },
  { note: 'Route watch, added today with one check', route: 'SFO-BOS', status: 'Watching', departIn: 90, span: 0 },
  { note: 'Route watch, nonstop only', route: 'LAX-JFK', status: 'Watching', departIn: 50, fields: { maxStops: 0 } },
  { note: 'Route watch, two included airlines', route: 'SFO-BOS', status: 'Watching', departIn: 65, fields: { includedAirlines: 'UA,DL' } },
  { note: 'Route watch, one excluded airline', route: 'BOS-MIA', status: 'Watching', departIn: 40, fields: { excludedAirlines: 'B6' } },
  { note: 'Route watch, family of four with bags', route: 'LAX-HNL', status: 'Watching', departIn: 110, fields: { passengers: 4, carryOnBags: 1, checkedBags: 1 } },
  { note: 'Route watch, business class', route: 'JFK-LHR', status: 'Watching', departIn: 130, fields: { cabinClass: 'business' } },
  { note: 'Route watch, first class', route: 'JFK-LAX', status: 'Watching', departIn: 85, fields: { cabinClass: 'first' } },
  { note: 'Route watch, Basic Economy', route: 'ATL-DEN', status: 'Watching', departIn: 35, fields: { fareTier: 'Basic Economy' } },
  { note: 'Route watch, paused', route: 'SEA-DEN', status: 'Watching', departIn: 70, fields: { isPaused: 1 } },
  { note: 'Route watch, target price set', route: 'DCA-ORD', status: 'Watching', departIn: 55, trend: 'drop', fields: { targetPrice: 110 } },
  { note: 'Route watch, notifications off', route: 'LAX-JFK', status: 'Watching', departIn: 95, fields: { disableNotifications: 1 } },
  { note: 'Route watch, tracks increases and drops', route: 'SFO-BOS', status: 'Watching', departIn: 48, trend: 'volatile', fields: { priceTrackingDirection: 'both' } },
  { note: 'Route watch, sold out checks', route: 'LAX-NRT', status: 'Watching', departIn: 25, events: ['SoldOut'] },
  { note: 'Route watch, failed and rate-limited checks', route: 'IAD-FRA', status: 'Watching', departIn: 100, events: ['Error', 'RateLimited'] },
  { note: 'Route watch, bag filter not applied', route: 'ATL-CDG', status: 'Watching', departIn: 120, events: ['degraded'], fields: { checkedBags: 1 } },
  { note: 'Route watch, estimated Standard fare', route: 'DCA-ORD', status: 'Watching', departIn: 42, events: ['estimated'], fields: { checkedBags: 1 } },
  { note: 'Route watch, priced in euros', route: 'LHR-DXB', status: 'Watching', departIn: 80, fields: { currency: 'EUR' } },
  { note: 'Route watch, custom check schedule', route: 'BOS-MIA', status: 'Watching', departIn: 105, fields: { scheduleOverride: '{"farOut":72,"standard":48,"finalStretch":6}' } },
];

const flexibleWatches: TestScenario[] = [
  { note: 'Flexible dates, 1 day either side', route: 'JFK-LAX', status: 'Watching', departIn: 62, span: 45, fields: { departureFlexDays: 1 } },
  { note: 'Flexible dates, 3 days either side', route: 'ATL-DEN', status: 'Watching', departIn: 88, span: 45, trend: 'drop', fields: { departureFlexDays: 3 } },
  { note: 'Flexible dates, up to 2 days earlier', route: 'LAX-HNL', status: 'Watching', departIn: 77, span: 45, fields: { departureFlexDays: 2, departureFlexDirection: 'before' } },
  { note: 'Flexible dates, up to 2 days later', route: 'SEA-DEN', status: 'Watching', departIn: 53, span: 45, fields: { departureFlexDays: 2, departureFlexDirection: 'after' } },
];

const roundTripWatches: TestScenario[] = [
  { note: 'Round-trip route watch, price dropping', route: 'JFK-LHR', status: 'Watching', departIn: 115, returnAfter: 9, trend: 'drop', span: 60 },
  { note: 'Round-trip route watch, price swings', route: 'LAX-HNL', status: 'Watching', departIn: 70, returnAfter: 7, trend: 'volatile', span: 60 },
  { note: 'Round-trip route watch, long-haul', route: 'LAX-NRT', status: 'Watching', departIn: 160, returnAfter: 14, span: 60 },
  { note: 'Round-trip route watch, two passengers', route: 'ATL-CDG', status: 'Watching', departIn: 140, returnAfter: 10, span: 60, fields: { passengers: 2 } },
  { note: 'Round trip, specific flights', route: 'BOS-MIA', airline: 'B6', status: 'Watching', departIn: 58, returnAfter: 5 },
  { note: 'Round trip, specific connecting flights', route: 'IAD-FRA', airline: 'UA', status: 'Watching', departIn: 98, returnAfter: 12, connecting: true },
];

const specificWatches: TestScenario[] = [
  { note: 'Specific flight, price dropping', route: 'JFK-LAX', airline: 'DL', status: 'Watching', departIn: 38, trend: 'drop' },
  { note: 'Specific flight with route alternatives', route: 'SFO-BOS', airline: 'UA', status: 'Watching', departIn: 66, fields: { monitorRouteAlternatives: 1 } },
  { note: 'Specific connecting flight', route: 'SEA-DEN', airline: 'DL', status: 'Watching', departIn: 72, connecting: true },
  { note: 'Specific overnight flight', route: 'JFK-LHR', airline: 'VS', status: 'Watching', departIn: 92 },
  { note: 'Specific flight with an ignored alternative', route: 'LAX-JFK', airline: 'AA', status: 'Watching', departIn: 44, ignoreCheapest: true, fields: { monitorRouteAlternatives: 1 } },
  { note: 'Manual flight, not booked', route: 'ATL-DEN', airline: 'WN', status: 'Watching', departIn: 56, entry: 'manual' },
  { note: 'Points flight, not booked', route: 'LAX-NRT', airline: 'JL', status: 'Watching', departIn: 150, entry: 'points', fields: { currency: 'AAdvantage' } },
];

const booked: TestScenario[] = [
  { note: 'Booked, price now lower', route: 'JFK-LAX', airline: 'B6', status: 'Booked', departIn: 47, bookedDaysBefore: 40, trend: 'drop' },
  { note: 'Booked, price now higher', route: 'DCA-ORD', airline: 'UA', status: 'Booked', departIn: 33, bookedDaysBefore: 35, trend: 'rise' },
  { note: 'Booked, leaving today', route: 'BOS-MIA', airline: 'DL', status: 'Booked', departIn: 0, bookedDaysBefore: 60 },
  { note: 'Booked round trip', route: 'JFK-LHR', airline: 'BA', status: 'Booked', departIn: 82, returnAfter: 8, bookedDaysBefore: 30, trend: 'drop' },
  { note: 'Booked connecting round trip', route: 'ATL-CDG', airline: 'DL', status: 'Booked', departIn: 125, returnAfter: 11, connecting: true, bookedDaysBefore: 25 },
  { note: 'Booked, rebooked once at a lower price', route: 'LAX-HNL', airline: 'HA', status: 'Booked', departIn: 64, bookedDaysBefore: 50, rebooked: true, trend: 'drop' },
  { note: 'Booked, three passengers with extras paid', route: 'SFO-BOS', airline: 'B6', status: 'Booked', departIn: 51, bookedDaysBefore: 20, fields: { passengers: 3, checkedBags: 1, nonFareExtrasAmount: 45 } },
  { note: 'Booked, watching route alternatives', route: 'SEA-DEN', airline: 'AS', status: 'Booked', departIn: 29, bookedDaysBefore: 28, fields: { monitorRouteAlternatives: 1 } },
  { note: 'Booked by hand', route: 'LHR-DXB', airline: 'EK', status: 'Booked', departIn: 97, bookedDaysBefore: 30, entry: 'manual' },
  { note: 'Booked with points and cash taxes', route: 'IAD-FRA', airline: 'LH', status: 'Booked', departIn: 108, bookedDaysBefore: 45, entry: 'points', fields: { currency: 'MileagePlus', taxesAmount: 5.6, taxesCurrency: 'USD' } },
  { note: 'Booked with a partner confirmation code', route: 'JFK-LHR', airline: 'DL', status: 'Booked', departIn: 74, bookedDaysBefore: 22, fields: { operatingPnr: 'TESTVS' } },
];

const past: TestScenario[] = [
  { note: 'Past, was booked', route: 'LAX-JFK', airline: 'DL', status: 'Past', departIn: -6, bookedDaysBefore: 50, trend: 'drop' },
  { note: 'Past, only watched', route: 'BOS-MIA', status: 'Past', departIn: -12, trend: 'rise' },
  { note: 'Past round trip, was booked', route: 'IAD-FRA', airline: 'UA', status: 'Past', departIn: -40, returnAfter: 9, bookedDaysBefore: 35 },
  { note: 'Past connecting flight, was booked', route: 'SFO-BOS', airline: 'UA', status: 'Past', departIn: -75, connecting: true, bookedDaysBefore: 30 },
  { note: 'Past points flight, was booked', route: 'JFK-LAX', airline: 'AA', status: 'Past', departIn: -95, bookedDaysBefore: 60, entry: 'points', fields: { currency: 'AAdvantage', taxesAmount: 5.6, taxesCurrency: 'USD' } },
  { note: 'Past manual flight, was booked', route: 'ATL-DEN', airline: 'WN', status: 'Past', departIn: -130, bookedDaysBefore: 40, entry: 'manual' },
  { note: 'Past route watch, over a year old', route: 'SEA-DEN', status: 'Past', departIn: -380, span: 60 },
  { note: 'Past, rebooked once', route: 'DCA-ORD', airline: 'AA', status: 'Past', departIn: -22, bookedDaysBefore: 45, rebooked: true, trend: 'drop' },
];

// OpenFareScraper is the only source that checks these. The airports come from `fields`.
const differentReturns: TestScenario[] = [
  { note: 'Round-trip route watch, returns to another airport', route: 'JFK-LHR', status: 'Watching', departIn: 110, returnAfter: 7, trend: 'drop', span: 60, events: ['missingAirlinePrices'], fields: { returnDestination: 'EWR' } },
  { note: 'Round trip, specific flights, returns from another airport', route: 'JFK-LHR', airline: 'BA', status: 'Watching', departIn: 86, returnAfter: 6, span: 60, events: ['missingAirlinePrices'], fields: { returnOrigin: 'LGW' } },
  { note: 'Booked round trip, both return airports differ', route: 'JFK-LHR', airline: 'VS', status: 'Booked', departIn: 120, returnAfter: 10, bookedDaysBefore: 30, events: ['missingTrips'], fields: { returnOrigin: 'LGW', returnDestination: 'EWR', checkedBags: 1 } },
];

export const TEST_SCENARIOS: TestScenario[] = [
  ...routeWatches,
  ...flexibleWatches,
  ...roundTripWatches,
  ...specificWatches,
  ...booked,
  ...past,
  ...differentReturns,
];
