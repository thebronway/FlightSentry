import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight, RouteItinerary } from '@/types';

const mockPinnedFetch = vi.fn();

vi.mock('@/services/ssrfDnsGuard', () => ({
  pinnedFetch: (...args: unknown[]) => mockPinnedFetch(...args),
}));

import { isConclusiveFlightList } from '@/services/providers/flightListCompleteness';
import { matchAndFilterItineraries } from '@/services/providers/itineraryMatcher';
import { checkOpenFareScraperPrice } from '@/services/providers/openFareScraper';

// Flight #14 in December 2026: United cancelled UA 2862 (IAD -> SFO) on 2027-04-01.
const trackedFlight = {
  id: 14,
  searchMode: 'FlightNumber',
  tripType: 'one_way',
  origin: 'WAS',
  destination: 'SFO, OAK, SJC',
  departureDate: '2027-04-01',
  departureFlexDays: 0,
  departureFlexDirection: 'both',
  airline: 'UA',
  flightNumber: '2862',
  legs: null,
  returnDate: null,
  includedAirlines: null,
  excludedAirlines: null,
  ignoredItineraries: '[]',
  fareTier: 'Standard',
  cabinClass: 'economy',
  passengers: 1,
  carryOnBags: 0,
  checkedBags: 0,
  estimateStandardWithBag: 1,
  baselinePrice: 314,
  currentPrice: 314,
  monitorRouteAlternatives: 1,
  status: 'Watching',
  isPaused: 0,
  isManual: 0,
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
} as Flight;

const unitedNonstop = (flightNumber: string, departs: string, arrives: string, price: number) => ({
  airline: 'UA',
  airlineName: 'United',
  flightNumber,
  origin: 'IAD',
  destination: 'SFO',
  price,
  departureTime: `2027-04-01 ${departs}`,
  arrivalTime: `2027-04-01 ${arrives}`,
  durationMinutes: 360,
  stops: 0,
  isNonstop: true,
  layoverAirports: [],
  maxLayoverMinutes: null,
});

// From a live Google Flights search on 2026-12-27.
const liveList = [
  unitedNonstop('1434', '12:35', '15:35', 314),
  unitedNonstop('1215', '15:53', '18:58', 414),
  unitedNonstop('1815', '16:50', '19:58', 350),
];

describe('isConclusiveFlightList', () => {
  const googleFull = { provider: 'google' as const, warnings: [] };

  it('accepts a full Google list for a one-way flight number', () => {
    expect(isConclusiveFlightList(trackedFlight, googleFull)).toBe(true);
  });

  it('rejects a Google list that did not fully load', () => {
    expect(
      isConclusiveFlightList(trackedFlight, { provider: 'google', warnings: ['google_results_incomplete'] })
    ).toBe(false);
  });

  it('rejects KAYAK and mixed results, which are capped', () => {
    expect(isConclusiveFlightList(trackedFlight, { provider: 'kayak', warnings: [] })).toBe(false);
    expect(isConclusiveFlightList(trackedFlight, { provider: 'both', warnings: [] })).toBe(false);
    expect(isConclusiveFlightList(trackedFlight, null)).toBe(false);
  });

  it('accepts route watches on a single date only', () => {
    expect(isConclusiveFlightList({ ...trackedFlight, searchMode: 'Route' }, googleFull)).toBe(true);
    expect(
      isConclusiveFlightList({ ...trackedFlight, searchMode: 'Route', departureFlexDays: 2 }, googleFull)
    ).toBe(false);
  });

  it('rejects flight watches whose list OpenFareScraper filtered to the flight', () => {
    expect(isConclusiveFlightList({ ...trackedFlight, monitorRouteAlternatives: 0 }, googleFull)).toBe(false);
  });

  it('rejects round trips and connecting flights', () => {
    expect(
      isConclusiveFlightList(
        { ...trackedFlight, tripType: 'round_trip', returnDate: '2027-04-08' },
        googleFull
      )
    ).toBe(false);
    const legs = JSON.stringify([
      { airline: 'UA', flightNumber: '100', origin: 'IAD', destination: 'DEN' },
      { airline: 'UA', flightNumber: '200', origin: 'DEN', destination: 'SFO' },
    ]);
    expect(isConclusiveFlightList({ ...trackedFlight, legs }, googleFull)).toBe(false);
  });
});

describe('matchAndFilterItineraries with a full list', () => {
  const itineraries = liveList as RouteItinerary[];

  it('marks a missing flight as not listed', () => {
    const result = matchAndFilterItineraries(trackedFlight, itineraries, {
      providerLabel: 'OpenFareScraper',
      listComplete: true,
    });
    expect(result.status).toBe('SoldOut');
    expect(result.notListed).toBe(true);
    expect(result.errorMessage).toBe(
      'OpenFareScraper returned the full list of 3 itineraries, but flight UA 2862 is not listed'
    );
  });

  it('keeps the existing result when the list may be partial', () => {
    const result = matchAndFilterItineraries(trackedFlight, itineraries, {
      providerLabel: 'OpenFareScraper',
    });
    expect(result.status).toBe('SoldOut');
    expect(result.notListed).toBeUndefined();
    expect(result.errorMessage).toBe(
      'OpenFareScraper returned 3 itineraries, but flight UA 2862 was not found'
    );
  });

  it('still matches the tracked flight when it is listed', () => {
    const result = matchAndFilterItineraries(
      { ...trackedFlight, flightNumber: '1215' },
      itineraries,
      { providerLabel: 'OpenFareScraper', listComplete: true }
    );
    expect(result.status).toBe('Success');
    expect(result.price).toBe(414);
    expect(result.notListed).toBeUndefined();
  });
});

describe('OpenFareScraper provider', () => {
  const healthBody = {
    status: 'ok',
    state: 'ready',
    version: '0.7.17',
    apiVersion: 'v1',
    latestVersion: '0.7.17',
    updateAvailable: false,
    announcements: [],
    paused: false,
    statusReason: null,
    retryAfter: null,
    queueDepth: 0,
    routingMode: 'us_ca_google_else_kayak',
    googleFailbackToKayak: true,
    engines: {
      google: { state: 'ready', circuitBreakerActive: false, rateLimited: false, statusReason: null, retryAfter: null, consecutiveErrors: 0, degraded: false },
      kayak: { state: 'ready', circuitBreakerActive: false, rateLimited: false, statusReason: null, retryAfter: null, consecutiveErrors: 0, degraded: false },
    },
  };

  const broadBody = (provider: 'google' | 'kayak', warnings: string[]) => ({
    status: 'Success',
    price: 314,
    totalPrice: 314,
    currency: 'USD',
    leadingAirline: 'UA',
    leadingFlightNumber: '1434',
    itineraries: liveList.map((it) => ({ ...it, provider })),
    errorMessage: null,
    meta: { durationMs: 6000, retryAfter: null, rawPayload: null, tripType: 'one_way', provider, warnings },
  });

  // The targeted carrier/flight lookup filters on OpenFareScraper's side and finds nothing.
  const targetedBody = {
    status: 'SoldOut',
    price: null,
    totalPrice: null,
    currency: 'USD',
    leadingAirline: null,
    leadingFlightNumber: null,
    itineraries: [],
    errorMessage: '0 of 198 Google Flights itineraries matched request filters.',
    meta: { durationMs: 5000, retryAfter: null, rawPayload: null, tripType: 'one_way', provider: 'google', warnings: [] },
  };

  const respondWith = (broad: unknown) => {
    let scrapes = 0;
    mockPinnedFetch.mockImplementation(async (url: string) => {
      const body = url.endsWith('/api/v1/health') ? healthBody : scrapes++ === 0 ? broad : targetedBody;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
  };

  const check = () =>
    checkOpenFareScraperPrice(trackedFlight, 'http://openfarescraper:4001', `ofs_${'a'.repeat(64)}`, 'USD');

  beforeEach(() => {
    mockPinnedFetch.mockReset();
  });

  it('reports not listed after a full Google list and the targeted lookup both miss', async () => {
    respondWith(broadBody('google', []));
    const result = await check();
    expect(result.status).toBe('SoldOut');
    expect(result.notListed).toBe(true);
  });

  it('does not report not listed when Google did not load its full list', async () => {
    respondWith(broadBody('google', ['google_results_incomplete']));
    const result = await check();
    expect(result.status).toBe('SoldOut');
    expect(result.notListed).toBeUndefined();
  });

  it('does not report not listed from KAYAK results', async () => {
    respondWith(broadBody('kayak', []));
    const result = await check();
    expect(result.status).toBe('SoldOut');
    expect(result.notListed).toBeUndefined();
  });
});
