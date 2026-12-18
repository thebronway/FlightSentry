import { NextRequest } from 'next/server';
import packageInfo from '../../../../../../package.json';
import { settingsDb } from '@/db/settings';
import { flightDb } from '@/db/flights';
import { emailQueueDb } from '@/db/emailQueue';
import { logsDb } from '@/db/logs';
import { evaluateQuotaReadOnly } from '@/services/quota';
import { checkScraperHealth, redactScraperSecrets, ScraperHealthResponse } from '@/services/providers/openFareScraper';
import { parseConfiguredPointsCurrencies } from '@/services/emailScanner/pointsMatcher';
import { requirePublicApiAuth } from '@/services/auth/apiGuard';
import { internalServerError, publicApiJson } from '@/services/publicApi/response';
import { getDataSourceStatus } from '@/utils/dataSourceStatus';
import { resolveScraperCircuitBreakerActive, resolveScraperRateLimited, resolveScraperUsageSummary } from '@/utils/openFareScraperHealth';
import { evaluateOpenFareScraperVersion } from '@/utils/openFareScraperVersion';

export const dynamic = 'force-dynamic';

const SCRAPER_HEALTH_TIMEOUT_MS = 2500;

function formatLastCheck(provider: 'serpapi' | 'searchapi' | 'openfarescraper') {
  const latest = logsDb.getByProvider(provider, 1)[0];
  if (!latest) return null;
  return {
    status: latest.status,
    statusCode: latest.statusCode ?? null,
    errorMessage: latest.errorMessage ? redactScraperSecrets(latest.errorMessage) : null,
    durationMs: latest.durationMs ?? null,
    queriedAt: latest.queriedAt,
  };
}

export async function GET(req: NextRequest) {
  const authCheck = await requirePublicApiAuth(req, 'read');
  if (authCheck.response) return authCheck.response;

  try {
    const settings = evaluateQuotaReadOnly(settingsDb.get());

    const allFlights = flightDb.getAll();
    const flightCounts = {
      watching: 0,
      booked: 0,
      paused: 0,
      past: 0,
      total: allFlights.length,
    };

    for (const f of allFlights) {
      if (f.status === 'Watching') flightCounts.watching += 1;
      else if (f.status === 'Booked') flightCounts.booked += 1;
      else if (f.status === 'Past') flightCounts.past += 1;
      if (f.status !== 'Past' && f.isPaused === 1) {
        flightCounts.paused += 1;
      }
    }

    const circuitBreakerActive = Boolean(
      settings.circuitBreakerUntil &&
        new Date(settings.circuitBreakerUntil) > new Date()
    );

    const serpQuota = settings.serpApiQuota ?? 0;
    const serpUsed = settings.serpApiUsed ?? 0;
    const serpRemaining =
      serpQuota > 0 ? Math.max(0, serpQuota - serpUsed) : null;

    const searchQuota = settings.searchApiQuota ?? 0;
    const searchUsed = settings.searchApiUsed ?? 0;
    const searchRemaining =
      searchQuota > 0 ? Math.max(0, searchQuota - searchUsed) : null;

    const priorityOrder = (settings.dataSourceStrategy || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const dsStatus = getDataSourceStatus(settings);
    const overallAvailable = dsStatus.available && !circuitBreakerActive;
    const availabilityReason = !dsStatus.available
      ? dsStatus.reason ?? null
      : circuitBreakerActive
      ? `Circuit breaker active until ${settings.circuitBreakerUntil}.`
      : null;

    const scraperUrl = (settings.openfareScraperUrl || '').trim();
    const scraperKey = (settings.openfareScraperApiKey || '').trim();
    const scraperEnabled = settings.openfareScraperEnabled === 1;
    const scraperConfigured = Boolean(scraperUrl && scraperKey);

    let scraperHealthPayload: Record<string, unknown> | null = null;
    if (scraperEnabled && scraperConfigured) {
      try {
        const liveHealth = await Promise.race<ScraperHealthResponse>([
          checkScraperHealth(scraperUrl, scraperKey),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error('OpenFareScraper health check timed out')),
              SCRAPER_HEALTH_TIMEOUT_MS
            )
          ),
        ]);

        const versionEval = evaluateOpenFareScraperVersion(liveHealth.version);
        const resolvedUsage = resolveScraperUsageSummary(liveHealth);
        const hourlyUsed = resolvedUsage?.hourlyUsed ?? 0;
        const hourlyLimit = resolvedUsage?.hourlyLimit ?? 0;
        const hourlyRemaining =
          hourlyLimit > 0 ? Math.max(0, hourlyLimit - hourlyUsed) : null;
        const dailyUsed = resolvedUsage?.dailyUsed ?? 0;
        const dailyLimit = resolvedUsage?.dailyLimit ?? 0;
        const dailyRemaining =
          dailyLimit > 0 ? Math.max(0, dailyLimit - dailyUsed) : null;

        const formatEngineHealth = (
          engine?: ScraperHealthResponse['engines'] extends infer E
            ? E extends { google: infer G }
              ? G
              : never
            : never
        ) => {
          if (!engine) return null;
          const engHourlyLimit = engine.usage?.hourlyLimit ?? 0;
          const engHourlyUsed = engine.usage?.hourlyUsed ?? 0;
          const engDailyLimit = engine.usage?.dailyLimit ?? 0;
          const engDailyUsed = engine.usage?.dailyUsed ?? 0;
          return {
            state: engine.state,
            circuitBreakerActive: engine.circuitBreakerActive === true,
            rateLimited: engine.rateLimited === true,
            statusReason: engine.statusReason
              ? redactScraperSecrets(engine.statusReason)
              : null,
            retryAfter: engine.retryAfter ?? null,
            rollingQuotas: {
              hourly: {
                used: engHourlyUsed,
                limit: engHourlyLimit,
                remaining:
                  engHourlyLimit > 0 ? Math.max(0, engHourlyLimit - engHourlyUsed) : null,
              },
              daily: {
                used: engDailyUsed,
                limit: engDailyLimit,
                remaining:
                  engDailyLimit > 0 ? Math.max(0, engDailyLimit - engDailyUsed) : null,
              },
            },
          };
        };

        scraperHealthPayload = {
          reachable: true,
          state: liveHealth.state,
          status: liveHealth.status,
          remotePaused: liveHealth.paused === true || liveHealth.state === 'paused',
          circuitBreakerActive: resolveScraperCircuitBreakerActive(liveHealth),
          rateLimited: resolveScraperRateLimited(liveHealth),
          statusReason: liveHealth.statusReason
            ? redactScraperSecrets(liveHealth.statusReason)
            : null,
          retryAfter: liveHealth.retryAfter ?? null,
          queueDepth: liveHealth.queueDepth ?? 0,
          version: liveHealth.version,
          latestVersion: liveHealth.latestVersion ?? null,
          updateAvailable:
            typeof liveHealth.updateAvailable === 'boolean'
              ? liveHealth.updateAvailable
              : null,
          versionStatus: versionEval.status,
          versionMessage: versionEval.message,
          routingMode: liveHealth.routingMode ?? null,
          googleFailbackToKayak:
            typeof liveHealth.googleFailbackToKayak === 'boolean'
              ? liveHealth.googleFailbackToKayak
              : null,
          pacing: liveHealth.pacing ?? null,
          engines: liveHealth.engines
            ? {
                google: formatEngineHealth(liveHealth.engines.google),
                kayak: formatEngineHealth(liveHealth.engines.kayak),
              }
            : null,
          rollingQuotas: {
            hourly: {
              used: hourlyUsed,
              limit: hourlyLimit,
              remaining: hourlyRemaining,
            },
            daily: {
              used: dailyUsed,
              limit: dailyLimit,
              remaining: dailyRemaining,
            },
          },
          error: null,
        };
      } catch (healthErr: any) {
        scraperHealthPayload = {
          reachable: false,
          state: null,
          status: null,
          remotePaused: null,
          circuitBreakerActive: null,
          rateLimited: null,
          statusReason: null,
          retryAfter: null,
          queueDepth: null,
          version: null,
          latestVersion: null,
          updateAvailable: null,
          versionStatus: null,
          versionMessage: null,
          routingMode: null,
          googleFailbackToKayak: null,
          pacing: null,
          engines: null,
          rollingQuotas: null,
          error: redactScraperSecrets(
            healthErr?.message || 'Unable to reach OpenFareScraper'
          ),
        };
      }
    }

    return authCheck.finish(
      publicApiJson(
        {
          version: packageInfo.version,
          timezone: settings.timezone || 'UTC',
          activeCurrency: (settings.currency || 'USD').trim(),
          pointsCurrencies: parseConfiguredPointsCurrencies(
            settings.pointsCurrencies
          ),
          globalPause: settings.globalPause === 1,
          availability: {
            configured: dsStatus.configured,
            available: overallAvailable,
            allPaused: dsStatus.allPaused,
            quotaExhausted: dsStatus.quotaExhausted,
            reason: availabilityReason,
          },
          circuitBreaker: {
            active: circuitBreakerActive,
            until: circuitBreakerActive
              ? settings.circuitBreakerUntil ?? null
              : null,
          },
          flightCounts,
          emailQueue: {
            enabled: settings.emailScannerEnabled === 1,
            pendingCount: emailQueueDb.countPending(),
          },
          providers: {
            strategyMode: settings.fallbackStrategyMode || 'sequential-query',
            priorityOrder,
            serpapi: {
              enabled: settings.serpApiEnabled === 1,
              paused: settings.serpApiPaused === 1,
              configured: Boolean((settings.serpApiKey || '').trim()),
              quotaMode: settings.serpApiQuotaMode || 'monthly',
              quota: serpQuota,
              used: serpUsed,
              remaining: serpRemaining,
              resetDate: settings.serpApiResetDate ?? null,
              lastCheck: formatLastCheck('serpapi'),
            },
            searchapi: {
              enabled: settings.searchApiEnabled === 1,
              paused: settings.searchApiPaused === 1,
              configured: Boolean((settings.searchApiKey || '').trim()),
              quotaMode: settings.searchApiQuotaMode || 'monthly',
              quota: searchQuota,
              used: searchUsed,
              remaining: searchRemaining,
              resetDate: settings.searchApiResetDate ?? null,
              lastCheck: formatLastCheck('searchapi'),
            },
            openfareScraper: {
              enabled: scraperEnabled,
              paused: settings.openfareScraperPaused === 1,
              configured: scraperConfigured,
              prioritizeFirst:
                (settings.openfareScraperPrioritizeFirst ?? 1) === 1,
              used: settings.openfareScraperUsed ?? 0,
              lastCheck: formatLastCheck('openfarescraper'),
              health: scraperHealthPayload,
            },
          },
        },
        { rateLimit: authCheck.rateLimit }
      )
    );
  } catch (error) {
    console.error('[PublicAPI] GET /api/v1/system/status failed:', error);
    return authCheck.finish(
      internalServerError(
        'Failed to retrieve system status.',
        authCheck.rateLimit
      )
    );
  }
}