import type { RouteSegment } from '../../src/types';
import type { BackupPayload } from '../../src/services/backup/types';
import { formatDateKeyInTimezone } from '../../src/utils/date';
import { computeArrivalDayOffset } from '../../src/utils/scheduleTime';
import packageInfo from '../../package.json';
import { buildScenarioOffers } from './offers';
import { buildPriceChecks, createRandom, TestCheck } from './priceChecks';
import { TEST_ROUTES } from './routes';
import { TEST_SCENARIOS, TestScenario } from './scenarios';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Nothing here can send a message, read a mailbox or spend a search credit. */
const SAFE_SETTINGS = {
  globalPause: 1,
  notificationsEnabled: 0,
  discordEnabled: 0,
  slackEnabled: 0,
  genericWebhookEnabled: 0,
  smtpEnabled: 0,
  emailScannerEnabled: 0,
  serpApiEnabled: 0,
  searchApiEnabled: 0,
  openfareScraperEnabled: 0,
  onboardingCompleted: 1,
  currency: 'USD',
  pointsCurrencies: '["AAdvantage","MileagePlus"]',
};

const clock = (value?: string): string | null => value?.slice(-5) ?? null;

function trackedLegs(legs: RouteSegment[] | undefined): string | null {
  if (!legs || legs.length < 2) return null;
  return JSON.stringify(
    legs.map(({ airline, flightNumber, origin, destination }) => ({
      airline,
      bookingAirline: airline,
      flightNumber,
      origin,
      destination,
    }))
  );
}

function bookingCheck(check: TestCheck, milestone: string, pnr: string, fields: TestScenario['fields']): TestCheck {
  return {
    ...check,
    status: 'Booked',
    metadata: JSON.stringify({
      milestone,
      pnr,
      nonFareExtrasAmount: fields?.nonFareExtrasAmount ?? null,
      taxesAmount: fields?.taxesAmount ?? null,
      taxesCurrency: fields?.taxesCurrency ?? null,
    }),
    degradedFilters: null,
    searchWarnings: null,
    standardFareEstimated: 0,
    sourceUsed: 'Price Paid',
    scraperEngine: null,
    // Just after the check whose price was paid
    checkedAt: new Date(Date.parse(check.checkedAt) + 60_000).toISOString(),
  };
}

function buildFlight(scenario: TestScenario, id: number, now: Date, today: string) {
  const { departureDate, returnDate, tracked, offers } = buildScenarioOffers(scenario, today);
  const random = createRandom(id * 7919);
  const [origin, destination] = scenario.route.split('-');
  const lastCheckMs =
    scenario.status === 'Past' ? Date.parse(`${departureDate}T12:00:00Z`) - DAY_MS : now.getTime() - 2 * HOUR_MS;

  const checks = buildPriceChecks(
    scenario,
    offers,
    tracked,
    TEST_ROUTES[scenario.route].fare,
    lastCheckMs,
    random
  );
  const history = [...checks];
  const pnr = `TEST${String(id).padStart(2, '0')}`;
  const milestoneSuffix = scenario.entry === 'points' ? ' (Points)' : scenario.entry === 'manual' ? ' (Manual)' : '';

  let purchase: TestCheck | null = null;
  let originalPurchase: TestCheck | null = null;
  const book = (daysBefore: number, milestone: string): TestCheck => {
    const bookedAtMs = lastCheckMs - daysBefore * DAY_MS;
    const basis = checks.filter((c) => Date.parse(c.checkedAt) <= bookedAtMs).pop() ?? checks[0];
    const row = bookingCheck(basis, milestone, pnr, scenario.fields);
    history.push(row);
    return row;
  };
  if (scenario.bookedDaysBefore !== undefined) {
    purchase = book(scenario.bookedDaysBefore, `Purchased Flight${milestoneSuffix}`);
    if (scenario.rebooked) {
      originalPurchase = purchase;
      purchase = book(Math.floor(scenario.bookedDaysBefore / 2), 'Rebooked Flight');
    }
  }
  history.sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));

  const trip = tracked?.itinerary;
  const alternative = scenario.ignoreCheapest ? offers[1].itinerary : null;
  const isManual = scenario.entry ? 1 : 0;
  const isPaused = isManual || Number(scenario.fields?.isPaused ?? 0);
  const last = checks[checks.length - 1];

  const flight: Record<string, unknown> = {
    id,
    searchMode: tracked ? 'FlightNumber' : 'Route',
    tripType: returnDate ? 'round_trip' : 'one_way',
    origin,
    destination,
    departureDate,
    returnDate,
    airline: trip?.airline ?? '',
    bookingAirline: trip?.airline ?? null,
    flightNumber: trip?.flightNumber ?? null,
    legs: trackedLegs(trip?.legs),
    departureTime: clock(trip?.departureTime),
    arrivalTime: clock(trip?.arrivalTime),
    arrivalDayOffset: trip ? computeArrivalDayOffset(trip.departureTime, trip.arrivalTime, departureDate) : null,
    returnAirline: trip?.returnAirline ?? null,
    returnFlightNumber: trip?.returnFlightNumber ?? null,
    returnLegs: trackedLegs(trip?.returnLegs),
    returnDepartureTime: clock(trip?.returnDepartureTime),
    returnArrivalTime: clock(trip?.returnArrivalTime),
    returnArrivalDayOffset:
      trip && returnDate
        ? computeArrivalDayOffset(trip.returnDepartureTime, trip.returnArrivalTime, returnDate)
        : null,
    ignoredItineraries: JSON.stringify(
      alternative
        ? [{ airline: alternative.airline, flightNumber: alternative.flightNumber, origin, destination }]
        : []
    ),
    fareTier: 'Standard',
    cabinClass: 'economy',
    baselinePrice: purchase?.price ?? checks[0].price,
    purchasePrice: purchase?.price ?? null,
    originalPurchasePrice: originalPurchase?.price ?? null,
    currentPrice: last.price,
    bookingDate: purchase?.checkedAt.slice(0, 10) ?? null,
    pnr: purchase ? pnr : null,
    notes: `Test data: ${scenario.note}`,
    status: scenario.status,
    wasBooked: purchase ? 1 : 0,
    createdAt: history[0].checkedAt,
    updatedAt: last.checkedAt,
    ...scenario.fields,
    isManual,
    isPaused,
    nextCheckAt:
      isPaused || scenario.status === 'Past' ? null : new Date(now.getTime() + (id + 12) * HOUR_MS).toISOString(),
  };
  return { flight, history };
}

/** Builds a restore file of made-up flights, with every date relative to `now` in `timezone`. */
export function buildTestData(now: Date, timezone = 'UTC'): BackupPayload {
  const today = formatDateKeyInTimezone(now, timezone);
  const built = TEST_SCENARIOS.map((scenario, i) => buildFlight(scenario, i + 1, now, today));
  return {
    format: 'flightsentry-backup',
    schemaVersion: 1,
    appVersion: packageInfo.version,
    exportedAt: now.toISOString(),
    scopes: { settings: true, secrets: false, flights: true },
    settings: { ...SAFE_SETTINGS },
    flights: built.map(({ flight }) => flight),
    priceHistory: built
      .flatMap(({ flight, history }) => history.map((check) => ({ flightId: flight.id, ...check })))
      .map((check, i) => ({ id: i + 1, ...check })),
  };
}
