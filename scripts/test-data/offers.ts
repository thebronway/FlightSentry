import { addDaysToIsoDate } from '../../src/utils/flexDates';
import { buildOffer, Direction, Offer, pairRoundTrip, reverseDirection } from './itineraries';
import { TEST_ROUTES } from './routes';
import { TestScenario } from './scenarios';

export interface ScenarioOffers {
  departureDate: string;
  returnDate: string | null;
  tracked: Offer | null; // The specific flight, or null for route watches
  offers: Offer[]; // Everything a price check stores
}

function flexOffsets(scenario: TestScenario): number[] {
  const days = Number(scenario.fields?.departureFlexDays ?? 0);
  const direction = scenario.fields?.departureFlexDirection ?? 'both';
  const start = direction === 'after' ? 0 : -days;
  const end = direction === 'before' ? 0 : days;
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function buildScenarioOffers(scenario: TestScenario, today: string): ScenarioOffers {
  const [origin, destination] = scenario.route.split('-');
  const outbound: Direction = { origin, destination, route: TEST_ROUTES[scenario.route] };
  const inbound = {
    ...reverseDirection(outbound),
    origin: String(scenario.fields?.returnOrigin ?? destination),
    destination: String(scenario.fields?.returnDestination ?? origin),
  };
  const departureDate = addDaysToIsoDate(today, scenario.departIn);
  const returnDate =
    scenario.returnAfter === undefined ? null : addDaysToIsoDate(departureDate, scenario.returnAfter);

  const included = scenario.fields?.includedAirlines;
  const excluded = scenario.fields?.excludedAirlines;
  const airlines = outbound.route.airlines.filter(
    (code) => (!included || String(included).split(',').includes(code)) && code !== excluded
  );

  const build = (airline: string, date: string, slot: number, connecting: boolean): Offer => {
    const out = buildOffer(outbound, airline, date, slot, connecting);
    return returnDate ? pairRoundTrip(out, buildOffer(inbound, airline, returnDate, slot, connecting)) : out;
  };

  const tracked = scenario.airline
    ? build(scenario.airline, departureDate, 0, Boolean(scenario.connecting))
    : null;
  if (tracked && !scenario.fields?.monitorRouteAlternatives) {
    return { departureDate, returnDate, tracked, offers: [tracked] };
  }

  const offsets = flexOffsets(scenario);
  const alternatives =
    offsets.length > 1
      ? offsets.map((offset, i) =>
          build(airlines[i % airlines.length], addDaysToIsoDate(departureDate, offset), i % 4, false)
        )
      : airlines
          .filter((code) => code !== scenario.airline)
          .map((code, i) => build(code, departureDate, i + 1, false));

  if (offsets.length === 1 && scenario.fields?.maxStops !== 0) {
    alternatives.push(build(airlines[0], departureDate, 4, true));
  }
  // Pairs a different return flight with the first outbound, for the round-trip filters.
  if (returnDate && !tracked) {
    alternatives.push(
      pairRoundTrip(
        buildOffer(outbound, airlines[0], departureDate, 1, false),
        buildOffer(inbound, airlines[airlines.length - 1], returnDate, 3, false)
      )
    );
  }

  return { departureDate, returnDate, tracked, offers: tracked ? [tracked, ...alternatives] : alternatives };
}
