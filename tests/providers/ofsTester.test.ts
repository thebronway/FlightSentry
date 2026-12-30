import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockRequireApiAuth = vi.fn();

vi.mock('@/services/auth/apiGuard', () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
}));

import {
  buildOfsPresetCatalog,
  evaluateOfsHealthAssertions,
  evaluateOfsScrapeAssertions,
  getOfsPresetsForMode,
  OFS_SUITE_MODES,
  summarizeAssertionStatus,
} from '@/services/providers/ofsTester';
import type {
  ScraperHealthResponse,
  ScraperQueryResponse,
} from '@/services/providers/openFareScraper';
import { devOfsTestRequestSchema } from '@/utils/validation';
import { GET as ofsTestGet, POST as ofsTestPost } from '@/app/api/dev/ofs-test/route';

const recommendedHealth: ScraperHealthResponse = {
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
  pacing: {
    google: { minJitterMs: 3000, maxJitterMs: 6000, settleDelayMs: 2500 },
    kayak: { minJitterMs: 2000, maxJitterMs: 4000, settleDelayMs: 2500 },
  },
  engines: {
    google: {
      state: 'ready',
      circuitBreakerActive: false,
      rateLimited: false,
      statusReason: null,
      retryAfter: null,
      consecutiveErrors: 0,
      degraded: false,
      usage: { hourlyUsed: 1, hourlyLimit: 10, dailyUsed: 4, dailyLimit: 50 },
    },
    kayak: {
      state: 'ready',
      circuitBreakerActive: false,
      rateLimited: false,
      statusReason: null,
      retryAfter: null,
      consecutiveErrors: 0,
      degraded: false,
      usage: { hourlyUsed: 0, hourlyLimit: 10, dailyUsed: 1, dailyLimit: 50 },
    },
  },
};

describe('ofsTester presets, assertions, barrel safety & /api/dev/ofs-test gate', () => {
  const originalEnableApiTester = process.env.ENABLE_API_TESTER;

  beforeEach(() => {
    delete process.env.ENABLE_API_TESTER;
    mockRequireApiAuth.mockResolvedValue({});
  });

  afterEach(() => {
    if (originalEnableApiTester === undefined) {
      delete process.env.ENABLE_API_TESTER;
    } else {
      process.env.ENABLE_API_TESTER = originalEnableApiTester;
    }
  });

  it('builds 4-tier preset budgets matching OFS_SUITE_MODES (3, 6, 10, 16)', () => {
    const catalog = buildOfsPresetCatalog('2027-06-10');
    expect(catalog).toHaveLength(16);

    for (const mode of OFS_SUITE_MODES) {
      const cases = getOfsPresetsForMode(mode.id, '2027-06-10');
      expect(cases).toHaveLength(mode.queryCount);
    }
  });

  it('keeps client barrel free of server-only better-sqlite3 / runner imports', () => {
    const indexSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/providers/ofsTester/index.ts'),
      'utf8'
    );
    expect(indexSource).not.toContain('runner');
    expect(indexSource).not.toContain('better-sqlite3');
  });

  it('evaluates v0.7.17 health and scrape assertions accurately', () => {
    const healthAssertions = evaluateOfsHealthAssertions(recommendedHealth);
    expect(summarizeAssertionStatus(healthAssertions)).toBe('pass');

    const catalog = buildOfsPresetCatalog('2027-06-10');
    const paxCase = catalog.find((c) => c.id === 'pax-baggage-scaling')!;
    const rawBody: ScraperQueryResponse = {
      status: 'Success',
      price: 200,
      totalPrice: 400,
      currency: 'USD',
      leadingAirline: 'DL',
      leadingFlightNumber: '452',
      itineraries: [
        {
          airline: 'DL',
          airlineName: 'Delta Air Lines',
          flightNumber: '452',
          origin: 'ATL',
          destination: 'DEN',
          price: 200,
          totalPrice: 400,
          departureTime: '2027-06-14 08:00',
          arrivalTime: '2027-06-14 09:45',
          duration: '3h 45m',
          durationMinutes: 225,
          stops: 0,
          isNonstop: true,
          layoverAirports: [],
          maxLayoverMinutes: null,
          provider: 'google',
        },
      ],
      errorMessage: null,
      meta: {
        durationMs: 2500,
        retryAfter: null,
        rawPayload: null,
        tripType: 'one_way',
        provider: 'google',
        failbackUsed: false,
        failbackReasons: [],
        degradedFilters: [],
        jitterMs: 1200,
        navigationsRun: 1,
        passengers: 2,
        carryOnBags: 1,
        checkedBags: 1,
        requestedDates: ['2027-06-14'],
        returnDate: null,
      },
    };

    const scrapeAssertions = evaluateOfsScrapeAssertions({
      testCase: paxCase,
      adapterResult: {
        status: 'Success',
        price: 200,
        leadingAirline: 'DL',
        leadingFlightNumber: '452',
        itineraries: rawBody.itineraries,
      },
      rawBody,
      activeCurrency: 'USD',
    });
    expect(summarizeAssertionStatus(scrapeAssertions)).toBe('pass');
  });

  it('validates devOfsTestRequestSchema payloads', () => {
    expect(devOfsTestRequestSchema.safeParse({ action: 'health' }).success).toBe(true);
    expect(
      devOfsTestRequestSchema.safeParse({
        action: 'scrape',
        testCase: {
          id: 'bad id!',
          title: 'Invalid',
          origin: 'JFK',
          destination: 'LAX',
          departureDate: '2027-06-10',
        },
      }).success
    ).toBe(false);
  });

  it('enforces auth, ENABLE_API_TESTER=true 404 gate, 405 on GET, and 400 on invalid POST', async () => {
    // 1. Unauthenticated caller is rejected with 401
    mockRequireApiAuth.mockResolvedValueOnce({
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    const unauthRes = await ofsTestGet(new NextRequest('http://localhost:4000/api/dev/ofs-test'));
    expect(unauthRes.status).toBe(401);

    // 2. ENABLE_API_TESTER unset -> 404 on GET and POST
    const disabledGet = await ofsTestGet(new NextRequest('http://localhost:4000/api/dev/ofs-test'));
    expect(disabledGet.status).toBe(404);

    const disabledPost = await ofsTestPost(
      new NextRequest('http://localhost:4000/api/dev/ofs-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'health' }),
      })
    );
    expect(disabledPost.status).toBe(404);

    // 3. ENABLE_API_TESTER=true -> 405 on GET, 400 on invalid POST payload
    process.env.ENABLE_API_TESTER = 'true';

    const enabledGet = await ofsTestGet(new NextRequest('http://localhost:4000/api/dev/ofs-test'));
    expect(enabledGet.status).toBe(405);

    const invalidPost = await ofsTestPost(
      new NextRequest('http://localhost:4000/api/dev/ofs-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'scrape', testCase: { id: 'bad id!' } }),
      })
    );
    expect(invalidPost.status).toBe(400);
  });
});