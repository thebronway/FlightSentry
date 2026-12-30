import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight, Settings } from '@/types';
import type { DataSourceResult } from '@/services/providers/datasource';

const mockScraper = vi.fn();
const mockSerpApi = vi.fn();
const mockSearchApi = vi.fn();

vi.mock('@/services/providers/openFareScraper', () => ({
  checkOpenFareScraperPrice: (...args: unknown[]) => mockScraper(...args),
}));
vi.mock('@/services/providers/serpapi', () => ({
  checkFlightPrice: (...args: unknown[]) => mockSerpApi(...args),
}));
vi.mock('@/services/providers/searchapi', () => ({
  checkSearchApiPrice: (...args: unknown[]) => mockSearchApi(...args),
}));
vi.mock('@/db/logs', () => ({ logsDb: { insert: vi.fn() } }));
vi.mock('@/services/searchTelemetry', () => ({
  beginSearchTelemetry: () => 'telemetry-id',
  finishSearchTelemetry: vi.fn(),
  recordSearchAttempt: vi.fn(),
  recordSearchFailover: vi.fn(),
  formatProviderLabel: (provider: string) => provider,
}));

import { executeSearchStrategy, RETURN_AIRPORTS_NEED_MAIN_SOURCE } from '@/services/providers/datasource';

const flight = {
  id: 14,
  searchMode: 'FlightNumber',
  tripType: 'one_way',
  origin: 'WAS',
  destination: 'SFO, OAK, SJC',
  departureDate: '2027-04-01',
  departureFlexDays: 0,
  airline: 'UA',
  flightNumber: '2862',
  fareTier: 'Standard',
  cabinClass: 'economy',
  passengers: 1,
  carryOnBags: 0,
  checkedBags: 0,
  estimateStandardWithBag: 1,
  monitorRouteAlternatives: 1,
} as Flight;

const settings = {
  timezone: 'UTC',
  currency: 'USD',
  openfareScraperEnabled: 1,
  openfareScraperPaused: 0,
  openfareScraperUrl: 'http://openfarescraper:4001',
  openfareScraperApiKey: 'ofs_key',
  serpApiEnabled: 1,
  serpApiPaused: 0,
  serpApiKey: 'serp_key',
  serpApiQuota: 100,
  serpApiUsed: 0,
  searchApiEnabled: 0,
  searchApiPaused: 0,
  searchApiKey: null,
  searchApiQuota: 100,
  searchApiUsed: 0,
  maxStoredItineraries: 12,
  carrierDiversityEnabled: 1,
} as unknown as Settings;

const scraperSoldOut = (extra: Partial<DataSourceResult>): DataSourceResult => ({
  price: null,
  status: 'SoldOut',
  scraperEngine: 'google',
  errorMessage: 'flight UA 2862 is not listed',
  ...extra,
});

const scraperFailure = (status: DataSourceResult['status']): DataSourceResult => ({
  price: null,
  status,
  errorMessage: 'OpenFareScraper is unavailable',
});

const success = { price: 200, status: 'Success', itineraries: [] };

const withBothBackups = {
  ...settings,
  searchApiEnabled: 1,
  searchApiKey: 'search_key',
} as Settings;

describe('Router: OpenFareScraper first, backups when it is unavailable', () => {
  beforeEach(() => {
    mockScraper.mockReset();
    mockSerpApi.mockReset().mockResolvedValue(success);
    mockSearchApi.mockReset().mockResolvedValue(success);
  });

  it.each([{ notListed: true }, {}])(
    'does not spend a backup credit when OpenFareScraper finds no match (%o)',
    async (extra) => {
      mockScraper.mockResolvedValue(scraperSoldOut(extra));
      const result = await executeSearchStrategy(flight, withBothBackups);
      expect(mockSerpApi).not.toHaveBeenCalled();
      expect(mockSearchApi).not.toHaveBeenCalled();
      expect(result).toMatchObject({ status: 'SoldOut', sourceUsed: 'openfarescraper', ...extra });
    }
  );

  it('does not call a backup when OpenFareScraper succeeds', async () => {
    mockScraper.mockResolvedValue(success);
    const result = await executeSearchStrategy(flight, withBothBackups);
    expect(result.sourceUsed).toBe('openfarescraper');
    expect(mockSerpApi).not.toHaveBeenCalled();
    expect(mockSearchApi).not.toHaveBeenCalled();
  });

  it.each(['Paused', 'RateLimited', 'Error'] as const)(
    'uses one backup when OpenFareScraper returns %s',
    async (status) => {
      mockScraper.mockResolvedValue(scraperFailure(status));
      const result = await executeSearchStrategy(flight, withBothBackups);
      expect(result).toMatchObject({ status: 'Success', sourceUsed: 'serpapi' });
      expect(mockSearchApi).not.toHaveBeenCalled();
    }
  );

  it('uses a backup when OpenFareScraper throws', async () => {
    mockScraper.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const result = await executeSearchStrategy(flight, settings);
    expect(result.sourceUsed).toBe('serpapi');
  });

  it('tries the second backup when the first one fails', async () => {
    mockScraper.mockResolvedValue(scraperFailure('Error'));
    mockSerpApi.mockResolvedValue(scraperFailure('Error'));
    const result = await executeSearchStrategy(flight, withBothBackups);
    expect(result.sourceUsed).toBe('searchapi');
  });

  it('returns the OpenFareScraper limit when there is no backup', async () => {
    mockScraper.mockResolvedValue(scraperFailure('RateLimited'));
    const result = await executeSearchStrategy(flight, { ...settings, serpApiEnabled: 0 });
    expect(result).toMatchObject({ status: 'RateLimited', sourceUsed: 'openfarescraper' });
  });

  describe('trips that return from or to a different airport', () => {
    const trip = {
      ...flight, tripType: 'round_trip', origin: 'LHR', destination: 'FLR', returnDate: '2027-04-08',
      returnOrigin: null, returnDestination: 'LCY',
    } as Flight;

    it.each(['Paused', 'RateLimited', 'Error'] as const)('never uses a backup when OpenFareScraper returns %s', async (status) => {
      mockScraper.mockResolvedValue(scraperFailure(status));
      const result = await executeSearchStrategy(trip, withBothBackups);
      expect(result).toMatchObject({ status, errorMessage: 'OpenFareScraper is unavailable' });
      expect(mockSerpApi).not.toHaveBeenCalled();
      expect(mockSearchApi).not.toHaveBeenCalled();
    });

    it('explains why nothing was checked when only backups are enabled', async () => {
      const result = await executeSearchStrategy(trip, { ...withBothBackups, openfareScraperEnabled: 0 });
      expect(result).toMatchObject({ status: 'Error', errorMessage: RETURN_AIRPORTS_NEED_MAIN_SOURCE });
      expect(mockSerpApi).not.toHaveBeenCalled();
    });
  });
});
