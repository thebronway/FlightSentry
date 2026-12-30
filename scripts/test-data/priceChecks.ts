import type { RouteItinerary } from '../../src/types';
import { Offer } from './itineraries';
import { CheckEvent, PriceTrend, TestScenario } from './scenarios';

const DAY_MS = 86_400_000;
const CHECK_EVERY_DAYS = 2;
const CABIN_FACTOR: Record<string, number> = { economy: 1, premium_economy: 1.8, business: 4, first: 5 };
const TREND_CHANGE: Record<PriceTrend, number> = { drop: -0.3, rise: 0.35, flat: 0, volatile: 0 };
const POINTS_PER_UNIT = 60;

export interface TestCheck {
  price: number;
  status: string;
  airline: string | null;
  flightNumber: string | null;
  metadata: string | null;
  degradedFilters: string | null;
  searchWarnings: string | null;
  standardFareEstimated: 0 | 1;
  sourceUsed: string;
  scraperEngine: string | null;
  checkedAt: string;
}

/** Small seeded generator, so the same day always produces the same file. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SOURCES = [
  { sourceUsed: 'openfarescraper', scraperEngine: 'google' },
  { sourceUsed: 'openfarescraper', scraperEngine: 'kayak' },
  { sourceUsed: 'openfarescraper', scraperEngine: 'google' },
  { sourceUsed: 'openfarescraper', scraperEngine: 'both' },
  { sourceUsed: 'serpapi', scraperEngine: null },
  { sourceUsed: 'searchapi', scraperEngine: null },
] as const;

function eventFor(events: CheckEvent[] | undefined, index: number): CheckEvent | null {
  if (!events || index === 0) return null;
  // Every check carries these; the failures appear now and then.
  const constant = events.find((e) => e === 'degraded' || e === 'estimated' || e === 'missingAirlinePrices' || e === 'missingTrips');
  if (constant) return constant;
  return index % 6 === 5 ? events[Math.floor(index / 6) % events.length] : null;
}

function priceOffers(offers: Offer[], level: number, passengers: number, engine: string | null, random: () => number) {
  return offers.map((offer, i): RouteItinerary => {
    const price = Math.round(level * offer.fareFactor * (0.98 + random() * 0.04));
    const provider = engine === 'both' ? (i % 2 ? 'kayak' : 'google') : (engine as 'google' | 'kayak' | null);
    return { ...offer.itinerary, price, totalPrice: price * passengers, ...(provider ? { provider } : {}) };
  });
}

export function buildPriceChecks(
  scenario: TestScenario,
  offers: Offer[],
  tracked: Offer | null,
  baseFare: number,
  lastCheckMs: number,
  random: () => number
): TestCheck[] {
  const span = scenario.span ?? 90;
  const trend = scenario.trend ?? 'flat';
  const swing = trend === 'volatile' ? 0.25 : 0.04;
  const passengers = Number(scenario.fields?.passengers ?? 1);
  const cabin = CABIN_FACTOR[String(scenario.fields?.cabinClass ?? 'economy')];
  const base = baseFare * cabin * (scenario.entry === 'points' ? POINTS_PER_UNIT : 1);
  const step = scenario.entry ? 10 : CHECK_EVERY_DAYS;
  const count = Math.floor(span / step) + 1;
  const checks: TestCheck[] = [];
  const hasOtherReturn = Boolean(scenario.fields?.returnOrigin || scenario.fields?.returnDestination);
  let lastPrice = Math.round(base);

  for (let i = 0; i < count; i++) {
    const progress = count > 1 ? i / (count - 1) : 0;
    const level = base * (1 + TREND_CHANGE[trend] * progress + swing * Math.sin(i / 3));
    const jitterMs = i === count - 1 ? 0 : Math.floor(random() * 3_600_000);
    const checkedAt = new Date(lastCheckMs - (count - 1 - i) * step * DAY_MS - jitterMs).toISOString();

    if (scenario.entry && tracked) {
      lastPrice = Math.round(level);
      checks.push({
        price: lastPrice,
        status: 'Success',
        airline: tracked.itinerary.airline,
        flightNumber: tracked.itinerary.flightNumber ?? null,
        metadata: null,
        degradedFilters: null,
        searchWarnings: null,
        standardFareEstimated: 0,
        sourceUsed: 'manual',
        scraperEngine: null,
        checkedAt,
      });
      continue;
    }

    const event = eventFor(scenario.events, i);
    const source = hasOtherReturn
      ? SOURCES[1]
      : event === 'RateLimited'
      ? SOURCES[0]
      : SOURCES[Math.floor(random() * SOURCES.length)];
    const failed = event === 'SoldOut' || event === 'Error' || event === 'RateLimited';
    const itineraries = priceOffers(offers, level, passengers, source.scraperEngine, random);
    const winner = tracked ? itineraries[0] : itineraries.reduce((best, it) => (it.price < best.price ? it : best));
    if (!failed) lastPrice = winner.price;

    checks.push({
      price: lastPrice,
      status: failed ? event : 'Success',
      airline: winner.airline,
      flightNumber: winner.flightNumber ?? null,
      metadata: failed ? null : JSON.stringify(itineraries),
      degradedFilters: event === 'degraded' ? '["checked_bags"]' : null,
      searchWarnings:
        event === 'missingAirlinePrices' ? '["airline_prices_may_be_missing"]' : event === 'missingTrips' ? '["matching_trips_may_be_missing"]' : null,
      standardFareEstimated: event === 'estimated' ? 1 : 0,
      ...source,
      checkedAt,
    });
  }
  return checks;
}
