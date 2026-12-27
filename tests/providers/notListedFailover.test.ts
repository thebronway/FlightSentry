import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Flight, Settings } from '@/types';
import type { DataSourceResult } from '@/services/providers/datasource';

const mockScraper = vi.fn();
const mockSerpApi = vi.fn();

vi.mock('@/services/providers/openFareScraper', () => ({
  checkOpenFareScraperPrice: (...args: unknown[]) => mockScraper(...args),
  checkScraperHealth: vi.fn(),
}));
vi.mock('@/services/providers/serpapi', () => ({
  checkFlightPrice: (...args: unknown[]) => mockSerpApi(...args),
}));
vi.mock('@/services/providers/searchapi', () => ({ checkSearchApiPrice: vi.fn() }));
vi.mock('@/db/logs', () => ({ logsDb: { insert: vi.fn() } }));
vi.mock('@/db/settings', () => ({ settingsDb: { getNextRoundRobinIndex: () => 0 } }));
vi.mock('@/services/searchTelemetry', () => ({
  beginSearchTelemetry: () => 'telemetry-id',
  finishSearchTelemetry: vi.fn(),
  recordSearchAttempt: vi.fn(),
  recordSearchFailover: vi.fn(),
  formatProviderLabel: (provider: string) => provider,
}));

import { executeSearchStrategy } from '@/services/providers/datasource';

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
  dataSourceStrategy: 'openfarescraper,serpapi',
  fallbackStrategyMode: 'sequential-query',
  openfareScraperEnabled: 1,
  openfareScraperPaused: 0,
  openfareScraperPrioritizeFirst: 1,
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

describe('Router: tracked flight missing from OpenFareScraper results', () => {
  beforeEach(() => {
    mockScraper.mockReset();
    mockSerpApi.mockReset();
    mockSerpApi.mockResolvedValue({ price: null, status: 'SoldOut', errorMessage: 'not found' });
  });

  it('does not spend a SerpAPI credit when the flight is not listed in a full list', async () => {
    mockScraper.mockResolvedValue(scraperSoldOut({ notListed: true }));
    const result = await executeSearchStrategy(flight, settings);
    expect(mockSerpApi).not.toHaveBeenCalled();
    expect(result.status).toBe('SoldOut');
    expect(result.notListed).toBe(true);
    expect(result.sourceUsed).toBe('openfarescraper');
  });

  it('still verifies with SerpAPI when the list may be partial', async () => {
    mockScraper.mockResolvedValue(scraperSoldOut({}));
    await executeSearchStrategy(flight, settings);
    expect(mockSerpApi).toHaveBeenCalledTimes(1);
  });
});
