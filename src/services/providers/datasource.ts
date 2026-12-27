import { Flight, Settings, RouteItinerary, CheckResultStatus, DegradedFilterType, ScraperEngine } from '../../types';
import { settingsDb } from '../../db/settings';
import { formatScraperEngineLabel } from '../../utils/scraperEngine';
import { logsDb } from '../../db/logs';
import { checkFlightPrice as querySerpApi } from './serpapi';
import { checkSearchApiPrice as querySearchApi } from './searchapi';
import { checkOpenFareScraperPrice as queryOpenFareScraper, checkScraperHealth } from './openFareScraper';
import { computeScraperBalancedUsageRatio } from '../../utils/openFareScraperHealth';
import { resolveEffectiveBaggageForQuery } from '../../utils/standardFareEstimation';
import { getTodayDateString } from '../../utils/date';
import { expandFlexDateWindow, formatFlexDateSpan, normalizeDepartureFlexDays } from '../../utils/flexDates';
import { redactProviderSecrets } from './secretRedaction';
import { ensureItineraryIncluded, ensureStopCategoryRepresentation } from '../../utils/routeIntelligence';
import { beginSearchTelemetry, finishSearchTelemetry, formatProviderLabel, recordSearchAttempt, recordSearchFailover } from '../searchTelemetry';
import { getOrderedProviders } from '../../utils/settingsHelpers';

export type DataSourceProvider = 'serpapi' | 'searchapi' | 'openfarescraper';

export interface DataSourceResult {
  price: number | null;
  status: CheckResultStatus;
  sourceUsed?: DataSourceProvider;
  leadingAirline?: string | null;
  leadingFlightNumber?: string | null;
  matchedDepartureTime?: string | null;
  matchedArrivalTime?: string | null;
  matchedArrivalDayOffset?: number | null;
  matchedReturnDepartureTime?: string | null;
  matchedReturnArrivalTime?: string | null;
  matchedReturnArrivalDayOffset?: number | null;
  creditsUsed?: number;
  itineraries?: RouteItinerary[];
  matchedItinerary?: RouteItinerary; // Tracked flight's own itinerary; always retained in stored history
  degradedFilters?: DegradedFilterType[];
  standardFareEstimated?: boolean;
  scraperEngine?: ScraperEngine | null;
  failbackUsed?: boolean;
  failbackReasons?: string[];
  notListed?: boolean; // Tracked flight missing from a full flight list: not verified with paid sources
  scheduleList?: RouteItinerary[]; // The full flight list, for schedule change tracking. Never stored.
  errorMessage?: string | null;
}

export const executeSearchStrategy = async (
  flight: Flight,
  settings: Settings,
  options?: { searchToken?: string | null }
): Promise<DataSourceResult> => {
  const isEnabled = (val: any) => val === 1 || val === true || val === '1' || val === 'true';
  const isPaused = (val: any) => val === 1 || val === true || val === '1' || val === 'true';

  console.log(`[Router] --- Check Flight #${flight.id} (${flight.origin} -> ${flight.destination}) ---`);
  console.log(`[Router] Configured Order: "${settings.dataSourceStrategy}" | Mode: "${settings.fallbackStrategyMode}"`);

  const configuredOrder: DataSourceProvider[] = getOrderedProviders(settings.dataSourceStrategy);

  const scraperUrl = (settings.openfareScraperUrl || '').trim();
  const scraperKey = (settings.openfareScraperApiKey || '').trim();

  const scraperActive =
    isEnabled(settings.openfareScraperEnabled) &&
    !isPaused(settings.openfareScraperPaused) &&
    Boolean(scraperUrl) &&
    Boolean(scraperKey);

  const prioritizeScraperFirst = settings.openfareScraperPrioritizeFirst !== 0;

  const serpKey = (settings.serpApiKey || '').trim();
  const searchKey = (settings.searchApiKey || '').trim();

  const isProviderActive = (api: DataSourceProvider): boolean => {
    if (api === 'openfarescraper') {
      return scraperActive;
    }
    if (api === 'serpapi') {
      return isEnabled(settings.serpApiEnabled) && !isPaused(settings.serpApiPaused) && Boolean(serpKey) &&
        (settings.serpApiQuota === 0 || settings.serpApiUsed < settings.serpApiQuota);
    }
    if (api === 'searchapi') {
      return isEnabled(settings.searchApiEnabled) && !isPaused(settings.searchApiPaused) && Boolean(searchKey) &&
        (settings.searchApiQuota === 0 || settings.searchApiUsed < settings.searchApiQuota);
    }
    return false;
  };

  const activeAll = configuredOrder.filter(isProviderActive);
  const activeMetered = activeAll.filter((api): api is 'serpapi' | 'searchapi' => api !== 'openfarescraper');

  console.log(`[Router] Active Providers: [${activeAll.join(', ')}] | ScraperFirst=${prioritizeScraperFirst}`);
  if (activeMetered.length === 0) {
    console.log(`[Router] Metered breakdown: SerpAPI(enabled=${isEnabled(settings.serpApiEnabled)}, paused=${isPaused(settings.serpApiPaused)}, hasKey=${Boolean(serpKey)}, used=${settings.serpApiUsed}/${settings.serpApiQuota}), SearchApi(enabled=${isEnabled(settings.searchApiEnabled)}, paused=${isPaused(settings.searchApiPaused)}, hasKey=${Boolean(searchKey)}, used=${settings.searchApiUsed}/${settings.searchApiQuota})`);
  }

  const minDepartureDate = getTodayDateString(settings.timezone);
  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: flight.tripType,
    searchMode: flight.searchMode,
  });
  const flexDates =
    flexDays > 0
      ? expandFlexDateWindow(flight.departureDate, flexDays, {
          minDate: minDepartureDate,
          direction: flight.departureFlexDirection,
        })
      : [flight.departureDate];
  const meteredFlexMultiCreditEnabled = settings.meteredFlexMultiCreditEnabled === 1;

  const buildProviderSubStatus = (strategy: DataSourceProvider): string | null => {
    if (flexDates.length <= 1) return null;
    const spanLabel = formatFlexDateSpan(flight.departureDate, flexDays, {
      minDate: minDepartureDate,
      direction: flight.departureFlexDirection,
    });
    if (strategy === 'openfarescraper') {
      return `Checking ${flexDates.length} dates (${spanLabel}) — anti-bot pacing adds ~3–6s between dates`;
    }
    if (meteredFlexMultiCreditEnabled) {
      return `Checking ${flexDates.length} dates (${spanLabel}) — multi-credit failover (${flexDates.length} credits)`;
    }
    return `Quota-safe failover: checking anchor date ${flight.departureDate} only (1 credit)`;
  };

  const adapterExecOptions = {
    minDepartureDate,
    meteredFlexMultiCreditEnabled,
  };

  const executeProvider = async (strategy: DataSourceProvider): Promise<DataSourceResult> => {
    console.log(`[Router] -> Executing: ${strategy}`);
    let result: DataSourceResult = { price: null, status: 'Error', sourceUsed: strategy };
    let failureReason: string | null = null;
    const startTime = Date.now();

    try {
      const activeCurrency = settings.currency || 'USD';
      if (strategy === 'serpapi' && serpKey) {
        result = {
          ...(await querySerpApi(flight, serpKey, activeCurrency, adapterExecOptions)),
          sourceUsed: strategy,
        };
      } else if (strategy === 'searchapi' && searchKey) {
        result = {
          ...(await querySearchApi(flight, searchKey, activeCurrency, adapterExecOptions)),
          sourceUsed: strategy,
        };
      } else if (strategy === 'openfarescraper' && scraperUrl && scraperKey) {
        result = {
          ...(await queryOpenFareScraper(
            flight,
            scraperUrl,
            scraperKey,
            activeCurrency,
            adapterExecOptions
          )),
          sourceUsed: strategy,
        };
      }
    } catch (error: any) {
      failureReason = redactProviderSecrets(error?.message || 'Unhandled provider exception');
      console.error(`[Router] Strategy ${strategy} threw an exception:`, failureReason);
    }

    const durationMs = Date.now() - startTime;

    if (result.status === 'Success' && result.itineraries && result.itineraries.length > 0) {
      const maxStored = settings.maxStoredItineraries ?? 12;
      const diversityActive = settings.carrierDiversityEnabled !== 0;
      result.itineraries = ensureItineraryIncluded(
        ensureStopCategoryRepresentation(
          result.itineraries,
          maxStored,
          diversityActive,
          flight.ignoredItineraries
        ),
        result.matchedItinerary
      );
    }

    if (result.status === 'Success') {
      const count = result.itineraries?.length || 0;
      const winner = result.leadingAirline || flight.airline || 'Carrier';
      const flightNumStr = result.leadingFlightNumber ? ` #${result.leadingFlightNumber}` : '';
      const engineLabel = formatScraperEngineLabel(result.scraperEngine);
      const engineSuffix = engineLabel
        ? ` [Engine: ${engineLabel}${result.failbackUsed ? ' (failback)' : ''}]`
        : '';
      const degradedSuffix =
        result.degradedFilters && result.degradedFilters.length > 0
          ? ` [Degraded filters: ${result.degradedFilters.join(', ')}]`
          : '';
      failureReason = `Retrieved fare: $${result.price} (${winner}${flightNumStr}, ${count} ${count === 1 ? 'itinerary' : 'itineraries'} captured)${engineSuffix}${degradedSuffix}`;
    } else if (result.status === 'Paused') {
      failureReason = result.errorMessage || failureReason || 'Scraper is globally paused';
      console.warn(`[Router] PAUSED state detected on provider: ${strategy}. Failing over to next provider.`);
    } else if (result.status === 'RateLimited') {
      failureReason = result.errorMessage || failureReason || 'Rate limit or anti-bot challenge (HTTP 429 / CAPTCHA) detected';
      console.warn(`[Router] RATE LIMIT / BOT BLOCK DETECTED on provider: ${strategy}. Logged for tracking.`);
    } else if (result.status === 'SoldOut') {
      failureReason = result.errorMessage || 'Upstream provider confirmed 0 matching flight itineraries for this route and date';
    } else if (result.status === 'Error' && !failureReason) {
      failureReason = result.errorMessage || `${strategy} query failed or returned an unparseable response`;
    }

    const safeFailureReason = failureReason ? redactProviderSecrets(failureReason) : null;

    // Persist execution log for diagnostics
    try {
      const flightNumLabel = flight.airline && flight.flightNumber
        ? `${flight.airline} ${flight.flightNumber}`
        : flight.airline || null;

      const statusCode =
        result.status === 'Success' || result.status === 'SoldOut'
          ? 200
          : result.status === 'RateLimited'
          ? 429
          : result.status === 'Paused'
          ? 503
          : 500;

      logsDb.insert({
        provider: strategy,
        route: flight.origin && flight.destination ? `${flight.origin} → ${flight.destination}` : null,
        flightNumber: flightNumLabel,
        departureDate: flight.departureDate,
        status: result.status,
        statusCode,
        errorMessage: safeFailureReason,
        durationMs,
      });
    } catch (logErr) {
      console.error('[Router] Failed to record query log:', logErr);
    }

    console.log(`[Router] Result from ${strategy}: Status=${result.status}, Price=${result.price}`);
    return result;
  };

  if (activeAll.length === 0) {
    console.warn(`[Router] No data source strategies eligible or available to run.`);
    const emptyMsg =
      'No eligible data source providers available (check enabled state, pause status, credentials, and quota)';
    const emptyTelemetryId = beginSearchTelemetry({
      id: options?.searchToken,
      flight,
      searchKind: 'fare_search',
      activeProvider: 'none',
      totalProviders: 0,
    });
    finishSearchTelemetry(emptyTelemetryId, 'failed', emptyMsg);
    return {
      price: null,
      status: 'Error',
      errorMessage: emptyMsg,
    };
  }

  // Helper to sort a candidate pool according to fallbackStrategyMode
  const orderPool = async (pool: DataSourceProvider[]): Promise<DataSourceProvider[]> => {
    if (pool.length <= 1) return [...pool];

    if (settings.fallbackStrategyMode === 'balanced-usage') {
      let scraperRatio = 0;
      if (pool.includes('openfarescraper')) {
        try {
          const health = await checkScraperHealth(scraperUrl, scraperKey);
          scraperRatio = computeScraperBalancedUsageRatio(health);
        } catch {
          scraperRatio = 0;
        }
      }

      const getUsageRatio = (api: DataSourceProvider): number => {
        if (api === 'openfarescraper') return scraperRatio;
        const quota = api === 'serpapi' ? settings.serpApiQuota : settings.searchApiQuota;
        const used = api === 'serpapi' ? settings.serpApiUsed : settings.searchApiUsed;
        if (quota <= 0) return 0;
        return used / quota;
      };

      const sorted = [...pool].sort((a, b) => getUsageRatio(a) - getUsageRatio(b));
      console.log(`[Router] Balanced usage order: [${sorted.map(a => `${a} (${(getUsageRatio(a) * 100).toFixed(1)}%)`).join(', ')}]`);
      return sorted;
    }

    if (settings.fallbackStrategyMode === 'exhaust-quota') {
      console.log(`[Router] Exhaust quota order: [${pool.join(', ')}]`);
      return [...pool];
    }

    // Round-Robin (sequential-query): Persistent SQLite atomic rotation
    const startIndex = settingsDb.getNextRoundRobinIndex(pool.length);
    const rotated = [
      ...pool.slice(startIndex),
      ...pool.slice(0, startIndex),
    ];
    console.log(`[Router] Persistent atomic round-robin primary: ${rotated[0]} (Rotation: [${rotated.join(', ')}])`);
    return rotated;
  };

  const queryBaggage = resolveEffectiveBaggageForQuery(flight);
  const needsCheckedBags = queryBaggage.effectiveCheckedBags > 0;

  let executionQueue: DataSourceProvider[] = [];
  if (needsCheckedBags) {
    // Capability-aware routing: prioritize checked-bag-capable providers ahead of SerpAPI
    const capablePool = activeAll.filter((api) => api !== 'serpapi');
    const fallbackPool = activeAll.filter((api) => api === 'serpapi');
    const capableMetered = capablePool.filter(
      (api): api is 'searchapi' => api === 'searchapi'
    );

    if (prioritizeScraperFirst && scraperActive) {
      executionQueue = ['openfarescraper', ...capableMetered, ...fallbackPool];
    } else {
      const orderedCapable = await orderPool(capablePool);
      executionQueue = [...orderedCapable, ...fallbackPool];
    }
    console.log(
      `[Router] Checked-bag capability routing active (effectiveCheckedBags=${queryBaggage.effectiveCheckedBags}). Execution queue: [${executionQueue.join(', ')}]`
    );
  } else if (prioritizeScraperFirst && scraperActive) {
    const orderedMetered = await orderPool(activeMetered);
    executionQueue = ['openfarescraper', ...orderedMetered];
    console.log(`[Router] Scraper-first priority active. Execution queue: [${executionQueue.join(', ')}]`);
  } else {
    executionQueue = await orderPool(activeAll);
  }

  const telemetryId = beginSearchTelemetry({
    id: options?.searchToken,
    flight,
    searchKind: 'fare_search',
    activeProvider: executionQueue[0],
    totalProviders: executionQueue.length,
    subStatus: buildProviderSubStatus(executionQueue[0]),
  });

  let lastResult: DataSourceResult | null = null;
  let lastErrorMessage: string | null = null;
  let previousStrategy: DataSourceProvider | null = null;
  let pendingFailoverReason: string | null = null;

  for (let i = 0; i < executionQueue.length; i++) {
    const strategy = executionQueue[i];
    const providerLabel = formatProviderLabel(strategy);

    if (i === 0) {
      recordSearchAttempt(telemetryId, {
        activeProvider: strategy,
        attemptNumber: 1,
        totalProviders: executionQueue.length,
        subStatus: buildProviderSubStatus(strategy),
      });
    } else if (previousStrategy) {
      recordSearchFailover(telemetryId, {
        previousProvider: previousStrategy,
        nextProvider: strategy,
        failoverReason:
          pendingFailoverReason ||
          `${formatProviderLabel(previousStrategy)} unavailable — switched to ${providerLabel}`,
        attemptNumber: i + 1,
        totalProviders: executionQueue.length,
        subStatus: buildProviderSubStatus(strategy),
      });
    }

    const remainingMetered = executionQueue.slice(i + 1).some(p => p !== 'openfarescraper');
    const result = await executeProvider(strategy);
    lastResult = result;

    if (result.status === 'Success') {
      finishSearchTelemetry(telemetryId, 'completed');
      return result;
    }

    if (result.status === 'SoldOut') {
      if (strategy === 'openfarescraper' && result.notListed) {
        console.warn(`[Router] Tracked flight is not listed in the full flight list. Skipping metered verification.`);
      } else if (strategy === 'openfarescraper' && remainingMetered) {
        console.warn(`[Router] Self-hosted scraper reported SoldOut. Verifying with metered provider failover.`);
        previousStrategy = strategy;
        pendingFailoverReason = `${providerLabel} returned 0 flights — verifying with metered provider`;
        continue;
      }
      finishSearchTelemetry(
        telemetryId,
        'failed',
        result.errorMessage || '0 matching itineraries found for this route and date'
      );
      return result;
    }

    if (result.errorMessage) {
      lastErrorMessage = result.errorMessage;
    }

    previousStrategy = strategy;
    if (result.status === 'Paused') {
      console.warn(`[Router] Provider ${strategy} is paused. Failing over to next provider.`);
      pendingFailoverReason = result.errorMessage || `${providerLabel} is paused`;
    } else if (result.status === 'RateLimited') {
      console.warn(`[Router] Rate limit detected on ${strategy}. Failing over to next provider.`);
      pendingFailoverReason = result.errorMessage || `${providerLabel} hit rate limit or cooldown`;
    } else {
      pendingFailoverReason = result.errorMessage || `${providerLabel} query failed`;
    }
  }

  if (lastResult && (lastResult.status === 'Paused' || lastResult.status === 'RateLimited') && activeMetered.length === 0) {
    finishSearchTelemetry(
      telemetryId,
      'failed',
      lastResult.errorMessage || lastErrorMessage || 'Provider paused or rate-limited'
    );
    return lastResult;
  }

  const finalError = lastErrorMessage || 'All active data source providers failed';
  finishSearchTelemetry(telemetryId, 'failed', finalError);
  return { price: null, status: 'Error', errorMessage: finalError };
};