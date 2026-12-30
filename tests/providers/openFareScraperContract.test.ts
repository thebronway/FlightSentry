import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight } from '@/types';

const mockPinnedFetch = vi.fn();

vi.mock('@/services/ssrfDnsGuard', () => ({
  pinnedFetch: (...args: unknown[]) => mockPinnedFetch(...args),
}));

import {
  checkOpenFareScraperPrice,
  checkScraperHealth,
  ScraperHealthResponse,
  ScraperQueryResponse,
} from '@/services/providers/openFareScraper';

interface JsonSchema {
  $ref?: string;
  type?: string | string[];
  required?: string[];
  properties?: Record<string, JsonSchema>;
  enum?: unknown[];
  pattern?: string;
  format?: string;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  items?: JsonSchema;
  oneOf?: JsonSchema[];
}

interface OpenApiFixture {
  openapi: string;
  info: { title: string; version: string };
  components: { schemas: Record<string, JsonSchema> };
  paths: Record<string, Record<string, any>>;
}

const fixturePath = path.resolve(process.cwd(), 'tests', 'fixtures', 'openfarescraper-openapi.json');
const openApiSpec = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as OpenApiFixture;

function resolveSchemaRef(schema: JsonSchema): JsonSchema {
  if (!schema.$ref) return schema;
  const prefix = '#/components/schemas/';
  if (!schema.$ref.startsWith(prefix)) {
    throw new Error(`Unsupported $ref in OpenAPI fixture: ${schema.$ref}`);
  }
  const name = schema.$ref.slice(prefix.length);
  const resolved = openApiSpec.components.schemas[name];
  if (!resolved) {
    throw new Error(`Missing schema component in OpenAPI fixture: ${name}`);
  }
  return resolved;
}

function validateValueAgainstSchema(
  value: unknown,
  rawSchema: JsonSchema,
  pathLabel: string
): string[] {
  const schema = resolveSchemaRef(rawSchema);
  const errors: string[] = [];

  if (schema.oneOf) {
    const branchResults = schema.oneOf.map((branch) =>
      validateValueAgainstSchema(value, branch, pathLabel)
    );
    if (!branchResults.some((errs) => errs.length === 0)) {
      errors.push(`${pathLabel}: value did not match any oneOf schema`);
    }
    return errors;
  }

  if (schema.type !== undefined) {
    const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    const matchesType = allowedTypes.some((t) => {
      if (t === 'null') return value === null;
      if (t === 'array') return Array.isArray(value);
      if (t === 'object') return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
      if (t === 'integer') return typeof value === 'number' && Number.isInteger(value);
      if (t === 'number') return typeof value === 'number' && Number.isFinite(value);
      if (t === 'string') return typeof value === 'string';
      if (t === 'boolean') return typeof value === 'boolean';
      return false;
    });
    if (!matchesType) {
      errors.push(
        `${pathLabel}: expected type ${allowedTypes.join('|')}, got ${
          value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value
        }`
      );
      return errors;
    }
  }

  if (value === null || value === undefined) {
    return errors;
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${pathLabel}: value ${JSON.stringify(value)} not in enum ${JSON.stringify(schema.enum)}`);
  }

  if (typeof value === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${pathLabel}: "${value}" does not match pattern ${schema.pattern}`);
    }
    if (schema.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      errors.push(`${pathLabel}: "${value}" is not a valid YYYY-MM-DD date`);
    }
    if (schema.format === 'date-time' && Number.isNaN(Date.parse(value))) {
      errors.push(`${pathLabel}: "${value}" is not a valid ISO date-time`);
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${pathLabel}: ${value} is below minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${pathLabel}: ${value} exceeds maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${pathLabel}: array length ${value.length} is below minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${pathLabel}: array length ${value.length} exceeds maxItems ${schema.maxItems}`);
    }
    if (schema.items) {
      value.forEach((item, idx) => {
        errors.push(...validateValueAgainstSchema(item, schema.items!, `${pathLabel}[${idx}]`));
      });
    }
  }

  if (typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    if (schema.required) {
      for (const reqKey of schema.required) {
        if (!(reqKey in obj) || obj[reqKey] === undefined) {
          errors.push(`${pathLabel}: missing required property "${reqKey}"`);
        }
      }
    }
    if (schema.properties) {
      for (const [key, propVal] of Object.entries(obj)) {
        if (propVal === undefined) continue;
        const propSchema = schema.properties[key];
        if (!propSchema) {
          errors.push(`${pathLabel}.${key}: unexpected property not in OpenAPI schema`);
          continue;
        }
        errors.push(...validateValueAgainstSchema(propVal, propSchema, `${pathLabel}.${key}`));
      }
    }
  }

  return errors;
}

const scrapeRequestSchema: JsonSchema =
  openApiSpec.paths['/api/v1/scrape'].post.requestBody.content['application/json'].schema;
const scrapeResponseSchema: JsonSchema = openApiSpec.components.schemas.ScrapeResponse;
const healthResponseSchema: JsonSchema = openApiSpec.components.schemas.HealthResponse;

const mockHealthBody: ScraperHealthResponse = {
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
      usage: { hourlyUsed: 2, hourlyLimit: 10, dailyUsed: 10, dailyLimit: 50 },
    },
    kayak: {
      state: 'ready',
      circuitBreakerActive: false,
      rateLimited: false,
      statusReason: null,
      retryAfter: null,
      consecutiveErrors: 0,
      degraded: false,
      usage: { hourlyUsed: 0, hourlyLimit: 10, dailyUsed: 0, dailyLimit: 50 },
    },
  },
};

const mockScrapeBody: ScraperQueryResponse = {
  status: 'Success',
  price: 412,
  totalPrice: 824,
  currency: 'USD',
  leadingAirline: 'BA',
  leadingFlightNumber: '178',
  itineraries: [
    {
      airline: 'BA',
      airlineName: 'British Airways',
      flightNumber: '178',
      origin: 'JFK',
      destination: 'LHR',
      price: 412,
      totalPrice: 824,
      departureTime: '2027-06-10 08:00',
      arrivalTime: '2027-06-10 20:05',
      duration: '7h 05m',
      durationMinutes: 425,
      stops: 0,
      isNonstop: true,
      layoverAirports: [],
      maxLayoverMinutes: null,
      provider: 'kayak',
      bookingProvider: 'British Airways',
      bookingProviderTier: 'airlines',
      codeshares: ['AA6190'],
      returnSlice: {
        airline: 'BA',
        airlineName: 'British Airways',
        flightNumber: '177',
        origin: 'LHR',
        destination: 'JFK',
        departureTime: '2027-06-17 13:15',
        arrivalTime: '2027-06-17 16:20',
        duration: '8h 05m',
        durationMinutes: 485,
        stops: 0,
        isNonstop: true,
        layoverAirports: [],
        maxLayoverMinutes: null,
        codeshares: ['AA6191'],
      },
    },
  ],
  errorMessage: null,
  meta: {
    durationMs: 4200,
    retryAfter: null,
    rawPayload: null,
    tripType: 'round_trip',
    provider: 'kayak',
    failbackUsed: false,
    failbackReasons: [],
    degradedFilters: ['exclude_basic_economy'],
    warnings: [],
    jitterMs: 0,
    navigationsRun: 1,
    passengers: 2,
    carryOnBags: 1,
    checkedBags: 1,
    requestedDates: ['2027-06-10'],
    returnDate: '2027-06-17',
  },
};

const baseFlight: Flight = {
  id: 1,
  searchMode: 'Route',
  tripType: 'one_way',
  origin: 'DCA',
  destination: 'LAX',
  departureDate: '2027-06-10',
  departureFlexDays: 0,
  departureFlexDirection: 'both',
  airline: 'ALL',
  flightNumber: null,
  legs: null,
  includedAirlines: null,
  excludedAirlines: null,
  fareTier: 'Standard',
  cabinClass: 'economy',
  passengers: 1,
  carryOnBags: 0,
  checkedBags: 0,
  estimateStandardWithBag: 1,
  baselinePrice: 300,
  currentPrice: 300,
  disableNotifications: 0,
  nextCheckAt: null,
  status: 'Watching',
  isPaused: 0,
  noRedeye: 0,
  priceTrackingDirection: 'drop',
  monitorRouteAlternatives: 0,
  isManual: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

async function captureScrapePayload(flight: Flight): Promise<Record<string, unknown>> {
  let capturedBody: Record<string, unknown> | null = null;

  mockPinnedFetch.mockImplementation(async (url: string, init?: { body?: string }) => {
    if (url.endsWith('/api/v1/health')) {
      return new Response(JSON.stringify(mockHealthBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/v1/scrape') && init?.body) {
      capturedBody = JSON.parse(init.body) as Record<string, unknown>;
      return new Response(JSON.stringify(mockScrapeBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected URL in contract test: ${url}`);
  });

  await checkOpenFareScraperPrice(
    flight,
    'http://openfarescraper:4001',
    `ofs_${'a'.repeat(64)}`,
    'USD'
  );

  expect(capturedBody).not.toBeNull();
  return capturedBody!;
}

describe('OpenFareScraper OpenAPI 3.1 contract parity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates HealthResponse and ScrapeResponse fixtures against OpenFareScraper OpenAPI 3.1 schemas', async () => {
    expect(openApiSpec.openapi).toBe('3.1.0');
    expect(validateValueAgainstSchema(mockHealthBody, healthResponseSchema, 'HealthResponse')).toEqual([]);
    expect(validateValueAgainstSchema(mockScrapeBody, scrapeResponseSchema, 'ScrapeResponse')).toEqual([]);

    mockPinnedFetch.mockResolvedValueOnce(
      new Response(JSON.stringify(mockHealthBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const health = await checkScraperHealth('http://openfarescraper:4001', `ofs_${'a'.repeat(64)}`);
    expect(health.state).toBe('ready');
    expect(health.engines?.google.state).toBe('ready');
    expect(health.engines?.kayak.state).toBe('ready');
  });

  it('generates schema-valid POST /api/v1/scrape payloads across one-way, round-trip, multi-leg, flex, co-location, baggage, and carrier-filter scenarios', async () => {
    const scenarios: Array<{ name: string; flight: Flight }> = [
      {
        name: 'one-way route with passengers, carry-on & checked bags',
        flight: {
          ...baseFlight,
          origin: 'DCA',
          destination: 'LAX',
          cabinClass: 'premium_economy',
          fareTier: 'Standard',
          passengers: 2,
          carryOnBags: 1,
          checkedBags: 2,
          maxStops: 1,
        },
      },
      {
        name: 'co-location metro & regional airports with carrier filters',
        flight: {
          ...baseFlight,
          origin: 'WAS',
          destination: 'DFW, DAL',
          includedAirlines: 'DL, AA',
          excludedAirlines: 'NK, F9',
          fareTier: 'Basic Economy',
        },
      },
      {
        name: 'one-way flexible multi-date window (±2d)',
        flight: {
          ...baseFlight,
          origin: 'JFK',
          destination: 'LAX',
          departureDate: '2027-06-10',
          departureFlexDays: 2,
          departureFlexDirection: 'both',
        },
      },
      {
        name: 'round-trip specific flight number watch',
        flight: {
          ...baseFlight,
          searchMode: 'FlightNumber',
          tripType: 'round_trip',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2027-06-10',
          returnDate: '2027-06-17',
          airline: 'BA',
          flightNumber: '178',
          returnAirline: 'BA',
          returnFlightNumber: '177',
          passengers: 2,
          carryOnBags: 1,
          checkedBags: 1,
        },
      },
      {
        name: 'round trip returning to a different airport',
        flight: {
          ...baseFlight,
          tripType: 'round_trip',
          origin: 'LHR',
          destination: 'FLR',
          departureDate: '2027-06-10',
          returnDate: '2027-06-17',
          returnDestination: 'LCY, LGW',
        },
      },
      {
        name: 'multi-leg connecting FlightNumber watch',
        flight: {
          ...baseFlight,
          searchMode: 'FlightNumber',
          origin: 'DCA',
          destination: 'LAX',
          airline: 'UA',
          flightNumber: '120',
          legs: JSON.stringify([
            { airline: 'UA', flightNumber: '120', origin: 'DCA', destination: 'DEN' },
            { airline: 'UA', flightNumber: '440', origin: 'DEN', destination: 'LAX' },
          ]),
        },
      },
    ];

    for (const scenario of scenarios) {
      const payload = await captureScrapePayload(scenario.flight);
      const errors = validateValueAgainstSchema(payload, scrapeRequestSchema, scenario.name);
      expect(errors, `Schema validation failed for "${scenario.name}":\n${errors.join('\n')}`).toEqual([]);
    }
  });

  const returnTrip: Flight = {
    ...baseFlight, tripType: 'round_trip', origin: 'LHR', destination: 'FLR',
    departureDate: '2027-06-10', returnDate: '2027-06-17',
  };

  it('sends only the return airports that differ from the reversed outbound flight', async () => {
    const payload = await captureScrapePayload({ ...returnTrip, returnOrigin: 'FLR', returnDestination: 'LCY, LGW' });
    expect(payload.returnDestination).toEqual(['LCY', 'LGW']);
    expect(payload).not.toHaveProperty('returnOrigin');
    const plain = await captureScrapePayload(returnTrip);
    expect(plain).not.toHaveProperty('returnDestination');
  });

  it('blocks older versions, keeps known warnings, and explains an empty limited list', async () => {
    const run = async (version: string, body: object = {}, warnings = ['airline_prices_may_be_missing', 'something_new']) => {
      const scrape = vi.fn();
      mockPinnedFetch.mockImplementation(async (url: string) => {
        if (url.endsWith('/api/v1/health')) return new Response(JSON.stringify({ ...mockHealthBody, version }));
        scrape();
        return new Response(JSON.stringify({
          ...mockScrapeBody,
          ...body,
          meta: { ...mockScrapeBody.meta, warnings },
        }));
      });
      const result = await checkOpenFareScraperPrice(
        { ...returnTrip, returnDestination: 'LCY' }, 'http://openfarescraper:4001', `ofs_${'a'.repeat(64)}`, 'USD'
      );
      return { result, scrape };
    };
    const old = await run('0.7.16');
    expect(old.result).toMatchObject({ status: 'Error', errorMessage: expect.stringContaining('minimum required version v0.7.17') });
    expect(old.scrape).not.toHaveBeenCalled();
    const current = await run('0.7.17');
    expect(current.scrape).toHaveBeenCalledTimes(1);
    expect(current.result.searchWarnings).toEqual(['airline_prices_may_be_missing']);
    const empty = await run('0.7.17', { status: 'SoldOut', price: null, itineraries: [] }, ['matching_trips_may_be_missing']);
    expect(empty.result).toMatchObject({
      status: 'SoldOut',
      searchWarnings: ['matching_trips_may_be_missing'],
      errorMessage: expect.stringContaining('may still be available'),
    });
  });

  it('propagates meta.provider, failbackUsed, and failbackReasons onto DataSourceResult', async () => {
    const failbackResponse: ScraperQueryResponse = {
      ...mockScrapeBody,
      meta: {
        ...mockScrapeBody.meta,
        provider: 'kayak',
        failbackUsed: true,
        failbackReasons: ['Google Flights in cooldown'],
      },
    };

    mockPinnedFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/api/v1/health')) {
        return new Response(JSON.stringify(mockHealthBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(failbackResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await checkOpenFareScraperPrice(
      {
        ...baseFlight,
        searchMode: 'FlightNumber',
        tripType: 'round_trip',
        origin: 'JFK',
        destination: 'LHR',
        departureDate: '2027-06-10',
        returnDate: '2027-06-17',
        airline: 'BA',
        flightNumber: '178',
        returnAirline: 'BA',
        returnFlightNumber: '177',
      },
      'http://openfarescraper:4001',
      `ofs_${'a'.repeat(64)}`,
      'USD'
    );

    expect(result.status).toBe('Success');
    expect(result.scraperEngine).toBe('kayak');
    expect(result.failbackUsed).toBe(true);
    expect(result.failbackReasons).toEqual(['Google Flights in cooldown']);
  });
});