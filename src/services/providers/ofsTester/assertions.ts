import { DataSourceResult } from '@/services/providers/datasource';
import { ScraperQueryResponse } from '@/services/providers/openFareScraper';
import { evaluateScraperReadiness, isValidUsageQuotaStats, resolveScraperUsageSummary, ScraperHealthResponse } from '@/utils/openFareScraperHealth';
import { evaluateOpenFareScraperVersion, OPENFARESCRAPER_MIN_VERSION } from '@/utils/openFareScraperVersion';
import { OfsAssertionItem, OfsAssertionStatus, OfsTestCaseInput } from './types';

export function summarizeAssertionStatus(assertions: OfsAssertionItem[]): OfsAssertionStatus {
  if (assertions.some((a) => a.status === 'fail')) return 'fail';
  if (assertions.some((a) => a.status === 'warn')) return 'warn';
  return 'pass';
}

export function evaluateOfsHealthAssertions(
  health: ScraperHealthResponse
): OfsAssertionItem[] {
  const assertions: OfsAssertionItem[] = [];

  const hasValidEngines =
    Boolean(health.engines?.google && health.engines?.kayak) &&
    isValidUsageQuotaStats(health.engines?.google?.usage) &&
    isValidUsageQuotaStats(health.engines?.kayak?.usage);
  const hasValidPacing = Boolean(
    health.pacing?.google &&
      typeof health.pacing.google.minJitterMs === 'number' &&
      health.pacing?.kayak &&
      typeof health.pacing.kayak.minJitterMs === 'number'
  );

  assertions.push({
    id: 'health-v1-contract',
    label: `OpenAPI v${OPENFARESCRAPER_MIN_VERSION} Health Contract`,
    status: health.apiVersion === 'v1' && hasValidEngines && hasValidPacing ? 'pass' : 'fail',
    detail:
      health.apiVersion === 'v1' && hasValidEngines && hasValidPacing
        ? `apiVersion=v1 with per-engine Google & KAYAK usage and pacing telemetry`
        : 'Missing apiVersion="v1", engines.{google,kayak}.usage, or pacing telemetry',
  });

  const versionEval = evaluateOpenFareScraperVersion(health.version);
  assertions.push({
    id: 'version-compatibility',
    label: 'Scraper Version Policy',
    status: versionEval.isBlocked
      ? 'fail'
      : versionEval.status === 'outdated' || health.updateAvailable
      ? 'warn'
      : 'pass',
    detail: versionEval.message
      ? versionEval.message
      : health.updateAvailable && health.latestVersion
      ? `Running v${health.version} (supported; upstream update v${health.latestVersion} available)`
      : `Running v${health.version} (meets recommended v${versionEval.recommendedVersion}+)`,
  });

  const readiness = evaluateScraperReadiness(health);
  const degradedEngineCount = (['google', 'kayak'] as const).filter(
    (k) => health.engines?.[k] && health.engines[k].state !== 'ready'
  ).length;

  assertions.push({
    id: 'engine-readiness',
    label: 'Routing & Engine Readiness',
    status: !readiness.ready ? 'fail' : degradedEngineCount > 0 ? 'warn' : 'pass',
    detail: readiness.ready
      ? `Ready engines: [${readiness.readyEngines.join(', ')}] (mode=${health.routingMode || 'default'}, queueDepth=${health.queueDepth})`
      : readiness.reason || 'No eligible OpenFareScraper engines are ready',
  });

  const usage = resolveScraperUsageSummary(health);
  if (usage) {
    const hourlyLeft = Math.max(0, usage.hourlyLimit - usage.hourlyUsed);
    const dailyLeft = Math.max(0, usage.dailyLimit - usage.dailyUsed);
    const minLeft = Math.min(hourlyLeft, dailyLeft);
    assertions.push({
      id: 'rolling-quota-headroom',
      label: 'Rolling Quota Headroom',
      status: minLeft === 0 ? 'fail' : minLeft <= 4 ? 'warn' : 'pass',
      detail: `Hourly: ${usage.hourlyUsed}/${usage.hourlyLimit} (${hourlyLeft} left) · Daily: ${usage.dailyUsed}/${usage.dailyLimit} (${dailyLeft} left)`,
    });
  } else {
    assertions.push({
      id: 'rolling-quota-headroom',
      label: 'Rolling Quota Headroom',
      status: 'fail',
      detail: 'Unable to resolve rolling quota counters from health payload',
    });
  }

  return assertions;
}

export function evaluateOfsScrapeAssertions(params: {
  testCase: OfsTestCaseInput;
  adapterResult: DataSourceResult;
  rawBody: ScraperQueryResponse | null;
  activeCurrency: string;
}): OfsAssertionItem[] {
  const { testCase, adapterResult, rawBody, activeCurrency } = params;
  const exp = testCase.expectations || {};
  const assertions: OfsAssertionItem[] = [];

  const hasValidEnvelope = Boolean(
    rawBody &&
      typeof rawBody.status === 'string' &&
      Array.isArray(rawBody.itineraries) &&
      rawBody.meta &&
      typeof rawBody.meta.durationMs === 'number' &&
      typeof rawBody.meta.navigationsRun === 'number'
  );

  assertions.push({
    id: 'scrape-v1-envelope',
    label: `OFS v${OPENFARESCRAPER_MIN_VERSION} Scrape Envelope & Meta`,
    status: hasValidEnvelope ? 'pass' : 'fail',
    detail: hasValidEnvelope
      ? `HTTP envelope valid (provider=${rawBody!.meta.provider || 'n/a'}, navs=${rawBody!.meta.navigationsRun}, jitter=${rawBody!.meta.jitterMs ?? 0}ms)`
      : adapterResult.errorMessage || 'Did not receive a valid ScrapeResponse JSON payload from OFS',
  });

  const itineraries = Array.isArray(adapterResult.itineraries) ? adapterResult.itineraries : [];
  const rawCount = Array.isArray(rawBody?.itineraries) ? rawBody!.itineraries.length : 0;

  if (adapterResult.status === 'Success' && adapterResult.price !== null && adapterResult.price > 0) {
    assertions.push({
      id: 'adapter-outcome',
      label: 'Fare Extraction & Match Status',
      status: 'pass',
      detail: `Success — lowest fare ${adapterResult.price} ${activeCurrency} (${rawCount} raw, ${itineraries.length} matched/stored)`,
    });
  } else if (adapterResult.status === 'SoldOut' && exp.allowSoldOutAsWarn && hasValidEnvelope) {
    assertions.push({
      id: 'adapter-outcome',
      label: 'Fare Extraction & Match Status',
      status: 'warn',
      detail: `SoldOut on pinned flight/leg schedule (${rawCount} raw itineraries returned by OFS; contract valid, flight # may not operate on ${testCase.departureDate})`,
    });
  } else {
    assertions.push({
      id: 'adapter-outcome',
      label: 'Fare Extraction & Match Status',
      status: 'fail',
      detail: `${adapterResult.status}: ${adapterResult.errorMessage || 'No valid priced itineraries returned'}`,
    });
  }

  if (exp.expectedEngine && exp.expectedEngine !== 'any' && rawBody?.meta?.provider) {
    const actualEngine = rawBody.meta.provider;
    const exactMatch = actualEngine === exp.expectedEngine;
    assertions.push({
      id: 'engine-attribution',
      label: `Serving Engine (${exp.expectedEngine})`,
      status: exactMatch ? 'pass' : rawBody.meta.failbackUsed ? 'warn' : 'fail',
      detail: exactMatch
        ? `Served directly by ${actualEngine}`
        : `Expected ${exp.expectedEngine}, served by ${actualEngine}${rawBody.meta.failbackUsed ? ' (via failback)' : ''}`,
    });
  }

  if (exp.expectCurrency && rawBody?.currency) {
    const matchesCurr = rawBody.currency.toUpperCase() === exp.expectCurrency.toUpperCase();
    assertions.push({
      id: 'currency-parity',
      label: `Currency Localization (${exp.expectCurrency})`,
      status: matchesCurr ? 'pass' : 'fail',
      detail: `Requested ${exp.expectCurrency}, OFS reported ${rawBody.currency}`,
    });
  }

  if (exp.expectPassengerScaling && exp.expectPassengerScaling > 1 && adapterResult.status === 'Success') {
    const sample = rawBody?.itineraries?.[0];
    const pax = exp.expectPassengerScaling;
    const validTotal =
      sample &&
      typeof sample.totalPrice === 'number' &&
      Math.abs(sample.totalPrice - sample.price * pax) <= Math.max(2, pax);
    assertions.push({
      id: 'passenger-scaling',
      label: `Per-Person vs. Group Total (${pax} Adults)`,
      status: validTotal ? 'pass' : 'fail',
      detail: sample
        ? `Per-person=${sample.price}, totalPrice=${sample.totalPrice ?? 'missing'} (meta.passengers=${rawBody?.meta?.passengers ?? 'n/a'}, carryOn=${rawBody?.meta?.carryOnBags ?? 'n/a'}, checked=${rawBody?.meta?.checkedBags ?? 'n/a'})`
        : 'No sample itinerary available to verify group total scaling',
    });
  }

  if (exp.expectRoundTripSlice && adapterResult.status === 'Success') {
    const withReturn = itineraries.filter((it) => Boolean(it.returnAirline && it.returnDepartureTime));
    assertions.push({
      id: 'round-trip-slice',
      label: 'Round-Trip returnSlice Pairing',
      status:
        rawBody?.meta?.tripType === 'round_trip' && withReturn.length > 0 ? 'pass' : 'fail',
      detail:
        withReturn.length > 0
          ? `${withReturn.length}/${itineraries.length} itineraries carry paired return leg details (meta.tripType=${rawBody?.meta?.tripType})`
          : 'Returned itineraries are missing paired returnSlice fields',
    });
  }

  if (exp.expectMultiDateCount && exp.expectMultiDateCount > 1 && hasValidEnvelope) {
    const reqDates = rawBody?.meta?.requestedDates || [];
    const distinctDates = new Set(
      itineraries.map((it) => it.departureDate).filter((d): d is string => Boolean(d))
    );
    const countMatches = reqDates.length === exp.expectMultiDateCount;
    assertions.push({
      id: 'flex-multi-date',
      label: `Flexible Window (${exp.expectMultiDateCount} Dates)`,
      status: !countMatches ? 'fail' : distinctDates.size >= 2 ? 'pass' : 'warn',
      detail: `meta.requestedDates=${reqDates.length} [${reqDates.join(', ')}]; itineraries span ${distinctDates.size} distinct departure date(s)`,
    });
  }

  if (exp.expectStandardBagProxy && adapterResult.status === 'Success') {
    const usedProxy = Boolean(adapterResult.standardFareEstimated);
    const servedByGoogle = adapterResult.scraperEngine === 'google' && !adapterResult.failbackUsed;
    assertions.push({
      id: 'standard-bag-proxy',
      label: 'Standard Economy Bag Proxy / Filter',
      status: usedProxy || servedByGoogle ? 'pass' : 'warn',
      detail: usedProxy
        ? '+1 checked bag proxy active (standardFareEstimated=true) and exclude_basic_economy degradation cleared'
        : servedByGoogle
        ? 'Served natively by Google Flights'
        : `standardFareEstimated=${String(usedProxy)}, degradedFilters=[${(adapterResult.degradedFilters || []).join(', ')}]`,
    });
  }

  if (exp.expectZeroBasicDegradation && adapterResult.status === 'Success') {
    const hasBasicDeg = (adapterResult.degradedFilters || []).includes('exclude_basic_economy');
    assertions.push({
      id: 'zero-basic-degradation',
      label: 'No Unapplied Basic Economy Warning',
      status: hasBasicDeg ? 'warn' : 'pass',
      detail: hasBasicDeg
        ? 'exclude_basic_economy was flagged as degraded (likely KAYAK failback)'
        : 'No unexpected exclude_basic_economy degradation flagged',
    });
  }

  if (exp.expectMaxStops !== undefined && itineraries.length > 0) {
    const violating = itineraries.filter((it) => (it.stops ?? 0) > exp.expectMaxStops!);
    assertions.push({
      id: 'max-stops-enforcement',
      label: `Max Stops Filter (≤ ${exp.expectMaxStops})`,
      status: violating.length === 0 ? 'pass' : 'fail',
      detail:
        violating.length === 0
          ? `All ${itineraries.length} itineraries have ≤ ${exp.expectMaxStops} stop(s)`
          : `${violating.length} itinerary(ies) exceeded maxStops=${exp.expectMaxStops}`,
    });
  }

  if ((exp.expectAllowedCarriers || exp.expectExcludedCarriers) && itineraries.length > 0) {
    const allowed = exp.expectAllowedCarriers ? new Set(exp.expectAllowedCarriers) : null;
    const excluded = exp.expectExcludedCarriers ? new Set(exp.expectExcludedCarriers) : null;
    const badAllowed = allowed ? itineraries.filter((it) => !allowed.has(it.airline)) : [];
    const badExcluded = excluded ? itineraries.filter((it) => excluded.has(it.airline)) : [];
    const ok = badAllowed.length === 0 && badExcluded.length === 0;
    assertions.push({
      id: 'carrier-filter-enforcement',
      label: 'Carrier Inclusion / Exclusion Compliance',
      status: ok ? 'pass' : 'fail',
      detail: ok
        ? `All ${itineraries.length} itineraries comply with carrier filters`
        : `Carrier filter violation: ${badAllowed.length} outside allowed list, ${badExcluded.length} in excluded list`,
    });
  }

  if (exp.expectProvenanceOrCodeshares && itineraries.length > 0) {
    const withProvenance = itineraries.filter((it) => Boolean(it.bookingProvider || it.bookingProviderTier));
    const withCodeshares = itineraries.filter((it) => Array.isArray(it.codeshares) && it.codeshares.length > 0);
    assertions.push({
      id: 'provenance-codeshares',
      label: 'Seller Provenance & Codeshare Metadata',
      status: withProvenance.length > 0 || withCodeshares.length > 0 ? 'pass' : 'warn',
      detail: `${withProvenance.length}/${itineraries.length} with seller provenance, ${withCodeshares.length}/${itineraries.length} with partner codeshares`,
    });
  }

  return assertions;
}