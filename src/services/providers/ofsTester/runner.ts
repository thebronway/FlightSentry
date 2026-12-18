import { Flight, Settings } from '@/types';
import { settingsDb } from '@/db/settings';
import { logsDb } from '@/db/logs';
import { redactSecretsFromUnknown } from '@/services/providers/devApiTester';
import { checkOpenFareScraperPrice, checkScraperHealth, redactScraperSecrets, ScraperQueryResponse } from '@/services/providers/openFareScraper';
import { getTodayDateString } from '@/utils/date';
import { normalizeDegradedFilters } from '@/utils/degradedFilters';
import { normalizeDepartureFlexDays, normalizeDepartureFlexDirection } from '@/utils/flexDates';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { evaluateScraperReadiness } from '@/utils/openFareScraperHealth';
import { evaluateOpenFareScraperVersion } from '@/utils/openFareScraperVersion';
import { normalizeScraperEngine } from '@/utils/scraperEngine';
import { evaluateOfsHealthAssertions, evaluateOfsScrapeAssertions, summarizeAssertionStatus } from './assertions';
import { OfsCredentialOverrides, OfsHealthDiagnosticResponse, OfsScrapeDiagnosticResponse, OfsTestCaseInput } from './types';

interface ResolvedOfsCredentials {
  credentialSource: 'saved' | 'temporary';
  scraperUrl: string;
  apiKey: string;
  secretPool: string[];
  errorMessage?: string;
}

function resolveOfsCredentials(
  stored: Settings,
  overrides?: OfsCredentialOverrides
): ResolvedOfsCredentials {
  const savedUrl = (stored.openfareScraperUrl || '').trim().replace(/\/+$/, '');
  const savedKey = (stored.openfareScraperApiKey || '').trim();
  const tempUrl = (overrides?.scraperUrl || '').trim().replace(/\/+$/, '');
  const tempKey = (overrides?.apiKey || '').trim();

  const secretPool = [savedKey, tempKey].filter((s) => s.length >= 6);
  const hasTempOverride = Boolean(tempUrl || tempKey);

  if (tempUrl && tempUrl !== savedUrl && !tempKey && savedKey) {
    return {
      credentialSource: 'temporary',
      scraperUrl: tempUrl,
      apiKey: '',
      secretPool,
      errorMessage:
        'Temporary API Key is required when overriding the Scraper Base URL (stored API keys are never sent to unsaved URLs).',
    };
  }

  const effectiveUrl = tempUrl || savedUrl;
  const effectiveKey = tempKey || savedKey;

  if (!effectiveUrl || !effectiveKey) {
    return {
      credentialSource: hasTempOverride ? 'temporary' : 'saved',
      scraperUrl: effectiveUrl,
      apiKey: effectiveKey,
      secretPool,
      errorMessage: hasTempOverride
        ? 'Both Scraper Base URL and Scraper API Key are required.'
        : 'No saved OpenFareScraper URL or API key configured in Settings (configure Settings -> Data Sources or supply temporary overrides).',
    };
  }

  return {
    credentialSource: hasTempOverride ? 'temporary' : 'saved',
    scraperUrl: effectiveUrl,
    apiKey: effectiveKey,
    secretPool,
  };
}

function scrubText(raw: string | null | undefined, secrets: string[]): string | null {
  if (!raw) return null;
  let out = redactScraperSecrets(raw);
  for (const s of secrets) {
    if (s && out.includes(s)) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  return out;
}

function buildSyntheticOfsFlight(
  testCase: OfsTestCaseInput,
  fallbackCurrency: string
): Flight {
  const nowIso = new Date().toISOString();
  const isRoundTrip = testCase.tripType === 'round_trip' && Boolean(testCase.returnDate);
  const flexDays = normalizeDepartureFlexDays(testCase.departureFlexDays ?? 0, {
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    searchMode: testCase.searchMode,
  });
  const flexDir =
    flexDays > 0 ? normalizeDepartureFlexDirection(testCase.departureFlexDirection) : 'both';
  const serializedLegs = serializeFlightLegs(testCase.legs ?? null);
  const serializedReturnLegs = isRoundTrip ? serializeFlightLegs(testCase.returnLegs ?? null) : null;
  const activeCurrency = (testCase.currency || fallbackCurrency || 'USD').trim().toUpperCase();

  return {
    id: 0,
    searchMode: testCase.searchMode,
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    origin: testCase.origin.trim().toUpperCase(),
    destination: testCase.destination.trim().toUpperCase(),
    departureDate: testCase.departureDate.trim(),
    departureFlexDays: flexDays,
    departureFlexDirection: flexDir,
    returnDate: isRoundTrip ? (testCase.returnDate || '').trim() : null,
    airline: (testCase.airline || 'ALL').trim().toUpperCase(),
    flightNumber: testCase.flightNumber ? testCase.flightNumber.trim() : null,
    legs: serializedLegs,
    returnAirline: isRoundTrip && testCase.returnAirline ? testCase.returnAirline.trim().toUpperCase() : null,
    returnFlightNumber: isRoundTrip && testCase.returnFlightNumber ? testCase.returnFlightNumber.trim() : null,
    returnLegs: serializedReturnLegs,
    includedAirlines: testCase.includedAirlines ? testCase.includedAirlines.trim().toUpperCase() : null,
    excludedAirlines: testCase.excludedAirlines ? testCase.excludedAirlines.trim().toUpperCase() : null,
    pnr: null,
    fareTier: testCase.fareTier,
    cabinClass: testCase.cabinClass,
    passengers: testCase.passengers,
    carryOnBags: testCase.carryOnBags,
    checkedBags: testCase.checkedBags,
    estimateStandardWithBag: testCase.estimateStandardWithBag === false ? 0 : 1,
    baselinePrice: 1,
    purchasePrice: null,
    originalPurchasePrice: null,
    targetPrice: null,
    currentPrice: 1,
    minDropDollar: null,
    minDropPercent: null,
    notes: null,
    scheduleOverride: null,
    disableNotifications: 1,
    nextCheckAt: nowIso,
    status: 'Watching',
    isPaused: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    noRedeye: 0,
    priceTrackingDirection: 'drop',
    maxStops: testCase.maxStops ?? null,
    currency: activeCurrency,
    monitorRouteAlternatives: testCase.monitorRouteAlternatives ? 1 : 0,
    isManual: 0,
  };
}

export async function runOfsHealthDiagnostic(params: {
  overrides?: OfsCredentialOverrides;
}): Promise<OfsHealthDiagnosticResponse> {
  const settings = settingsDb.get();
  const creds = resolveOfsCredentials(settings, params.overrides);
  const executedAt = new Date().toISOString();

  if (creds.errorMessage) {
    return {
      action: 'health',
      executedAt,
      durationMs: 0,
      credentialSource: creds.credentialSource,
      reachable: false,
      overallStatus: 'fail',
      health: null,
      versionEvaluation: null,
      readyEngines: [],
      errorMessage: creds.errorMessage,
      assertions: [
        {
          id: 'credentials-configured',
          label: 'OpenFareScraper Credentials',
          status: 'fail',
          detail: creds.errorMessage,
        },
      ],
    };
  }

  const startMs = Date.now();
  try {
    const health = await checkScraperHealth(creds.scraperUrl, creds.apiKey);
    const durationMs = Date.now() - startMs;
    const versionEvaluation = evaluateOpenFareScraperVersion(health.version);
    const readiness = evaluateScraperReadiness(health);
    const assertions = evaluateOfsHealthAssertions(health);

    return {
      action: 'health',
      executedAt,
      durationMs,
      credentialSource: creds.credentialSource,
      reachable: true,
      overallStatus: summarizeAssertionStatus(assertions),
      health: redactSecretsFromUnknown(health, creds.secretPool) as typeof health,
      versionEvaluation,
      readyEngines: readiness.readyEngines,
      errorMessage: null,
      assertions,
    };
  } catch (err: any) {
    const durationMs = Date.now() - startMs;
    const safeError =
      scrubText(err?.message || 'Failed to connect to OpenFareScraper /api/v1/health', creds.secretPool) ||
      'Health check failed';

    return {
      action: 'health',
      executedAt,
      durationMs,
      credentialSource: creds.credentialSource,
      reachable: false,
      overallStatus: 'fail',
      health: null,
      versionEvaluation: null,
      readyEngines: [],
      errorMessage: safeError,
      assertions: [
        {
          id: 'health-reachability',
          label: 'GET /api/v1/health Reachability & Auth',
          status: 'fail',
          detail: safeError,
        },
      ],
    };
  }
}

export async function runOfsSingleCaseDiagnostic(params: {
  testCase: OfsTestCaseInput;
  overrides?: OfsCredentialOverrides;
  countUsage?: boolean;
}): Promise<OfsScrapeDiagnosticResponse> {
  const settings = settingsDb.get();
  const creds = resolveOfsCredentials(settings, params.overrides);
  const executedAt = new Date().toISOString();
  const fallbackCurrency = (settings.currency || 'USD').trim().toUpperCase();
  const syntheticFlight = buildSyntheticOfsFlight(params.testCase, fallbackCurrency);
  const activeCurrency = (syntheticFlight.currency || fallbackCurrency).toUpperCase();

  if (creds.errorMessage) {
    return {
      action: 'scrape',
      executedAt,
      caseId: params.testCase.id,
      title: params.testCase.title,
      durationMs: 0,
      credentialSource: creds.credentialSource,
      quotaIncremented: false,
      adapterStatus: 'Error',
      overallStatus: 'fail',
      lowestPrice: null,
      totalGroupPrice: null,
      currency: activeCurrency,
      leadingAirline: null,
      leadingFlightNumber: null,
      scraperEngine: null,
      failbackUsed: false,
      failbackReasons: [],
      degradedFilters: [],
      standardFareEstimated: false,
      navigationsRun: null,
      jitterMs: null,
      requestedDates: [],
      rawItineraryCount: 0,
      matchedItineraryCount: 0,
      itineraries: [],
      errorMessage: creds.errorMessage,
      assertions: [
        {
          id: 'credentials-configured',
          label: 'OpenFareScraper Credentials',
          status: 'fail',
          detail: creds.errorMessage,
        },
      ],
      rawPayload: null,
    };
  }

  let capturedRaw: ScraperQueryResponse | null = null;
  const startMs = Date.now();
  const adapterResult = await checkOpenFareScraperPrice(
    syntheticFlight,
    creds.scraperUrl,
    creds.apiKey,
    activeCurrency,
    {
      minDepartureDate: getTodayDateString(settings.timezone),
      scraperProviderOverride: params.testCase.providerOverride || undefined,
      includeScraperRawPayload: Boolean(params.testCase.includeRawDom),
      onRawPayload: (raw) => {
        capturedRaw = raw as ScraperQueryResponse;
      },
    }
  );
  const durationMs = Date.now() - startMs;

  let quotaIncremented = false;
  if (
    params.countUsage === true &&
    creds.credentialSource === 'saved' &&
    (adapterResult.status === 'Success' || adapterResult.status === 'SoldOut')
  ) {
    settingsDb.incrementApiUsage('openfarescraper', 1);
    quotaIncremented = true;
  }

  const rawBody = capturedRaw as ScraperQueryResponse | null;
  const itineraries = Array.isArray(adapterResult.itineraries)
    ? [...adapterResult.itineraries].sort((a, b) => a.price - b.price)
    : [];
  const lowestPrice =
    adapterResult.status === 'Success' && adapterResult.price !== null
      ? adapterResult.price
      : itineraries[0]?.price ?? null;
  const pax = syntheticFlight.passengers ?? 1;
  const totalGroupPrice =
    typeof rawBody?.totalPrice === 'number' && rawBody.totalPrice > 0
      ? rawBody.totalPrice
      : lowestPrice !== null
      ? Math.round(lowestPrice * pax * 100) / 100
      : null;

  const assertions = evaluateOfsScrapeAssertions({
    testCase: params.testCase,
    adapterResult,
    rawBody,
    activeCurrency,
  });
  const overallStatus = summarizeAssertionStatus(assertions);
  const safeError = scrubText(adapterResult.errorMessage, creds.secretPool);

  try {
    const statusCode =
      adapterResult.status === 'Success' || adapterResult.status === 'SoldOut'
        ? 200
        : adapterResult.status === 'RateLimited'
        ? 429
        : adapterResult.status === 'Paused'
        ? 503
        : 500;
    const modeTag = `[Dev OFS Test • ${params.testCase.id}]`;
    logsDb.insert({
      provider: 'openfarescraper',
      route: `${syntheticFlight.origin} → ${syntheticFlight.destination}`,
      flightNumber:
        syntheticFlight.searchMode === 'FlightNumber' && syntheticFlight.flightNumber
          ? `${syntheticFlight.airline} ${syntheticFlight.flightNumber}`
          : null,
      departureDate: syntheticFlight.departureDate,
      status: adapterResult.status,
      statusCode,
      errorMessage: safeError
        ? `${modeTag} ${safeError}`
        : `${modeTag} Status=${adapterResult.status}, Price=${lowestPrice ?? 'null'}, Assertions=${overallStatus.toUpperCase()}`,
      durationMs,
    });
  } catch (logErr) {
    console.error('[OfsTester] Failed to record diagnostic log:', logErr);
  }

  return {
    action: 'scrape',
    executedAt,
    caseId: params.testCase.id,
    title: params.testCase.title,
    durationMs,
    credentialSource: creds.credentialSource,
    quotaIncremented,
    adapterStatus: adapterResult.status,
    overallStatus,
    lowestPrice,
    totalGroupPrice,
    currency: rawBody?.currency || activeCurrency,
    leadingAirline: adapterResult.leadingAirline || itineraries[0]?.airline || null,
    leadingFlightNumber: adapterResult.leadingFlightNumber || itineraries[0]?.flightNumber || null,
    scraperEngine: normalizeScraperEngine(adapterResult.scraperEngine ?? rawBody?.meta?.provider),
    failbackUsed: Boolean(adapterResult.failbackUsed ?? rawBody?.meta?.failbackUsed),
    failbackReasons: (adapterResult.failbackReasons || rawBody?.meta?.failbackReasons || [])
      .map((r) => scrubText(r, creds.secretPool))
      .filter((r): r is string => Boolean(r)),
    degradedFilters: normalizeDegradedFilters(adapterResult.degradedFilters ?? rawBody?.meta?.degradedFilters),
    standardFareEstimated: Boolean(adapterResult.standardFareEstimated),
    navigationsRun: typeof rawBody?.meta?.navigationsRun === 'number' ? rawBody.meta.navigationsRun : null,
    jitterMs: typeof rawBody?.meta?.jitterMs === 'number' ? rawBody.meta.jitterMs : null,
    requestedDates: Array.isArray(rawBody?.meta?.requestedDates) ? rawBody!.meta.requestedDates : [],
    rawItineraryCount: Array.isArray(rawBody?.itineraries) ? rawBody!.itineraries.length : 0,
    matchedItineraryCount: itineraries.length,
    itineraries,
    errorMessage: safeError,
    assertions,
    rawPayload: redactSecretsFromUnknown(rawBody, creds.secretPool),
  };
}