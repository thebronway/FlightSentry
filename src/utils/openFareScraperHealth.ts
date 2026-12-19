export type ScraperEngineKey = 'google' | 'kayak';
export type ScraperRoutingMode =
  | 'us_ca_google_else_kayak'
  | 'google_only'
  | 'kayak_only'
  | 'both';
export type ScraperHealthState = 'ready' | 'rate_limited' | 'cooldown' | 'paused';

export interface UsageQuotaStats {
  hourlyUsed: number;
  hourlyLimit: number;
  dailyUsed: number;
  dailyLimit: number;
}

export interface EnginePacingTelemetry {
  minJitterMs: number;
  maxJitterMs: number;
  settleDelayMs: number;
}

export interface ScraperAnnouncementItem {
  id: string;
  active: boolean;
  severity: 'info' | 'warning';
  title: string;
  message: string;
  linkUrl?: string | null;
  linkText?: string | null;
  maxVersion?: string | null;
  expiresAt?: string | null;
}

export interface EngineHealthTelemetry {
  state: ScraperHealthState;
  circuitBreakerActive: boolean;
  rateLimited: boolean;
  statusReason: string | null;
  retryAfter: string | null;
  consecutiveErrors: number;
  degraded: boolean;
  usage: UsageQuotaStats;
}

export interface ScraperHealthResponse {
  status: 'ok' | 'rate_limited' | 'cooldown' | 'paused';
  state: ScraperHealthState;
  version: string;
  apiVersion: string;
  latestVersion?: string | null;
  updateAvailable?: boolean;
  announcements?: ScraperAnnouncementItem[];
  paused: boolean;
  circuitBreakerActive?: boolean;
  rateLimited?: boolean;
  statusReason: string | null;
  retryAfter: string | null;
  queueDepth: number;
  usage?: UsageQuotaStats;
  routingMode?: ScraperRoutingMode;
  googleFailbackToKayak?: boolean;
  pacing?: {
    google: EnginePacingTelemetry;
    kayak: EnginePacingTelemetry;
  };
  engines?: {
    google: EngineHealthTelemetry;
    kayak: EngineHealthTelemetry;
  };
}

export interface ScraperReadinessEvaluation {
  ready: boolean;
  status: ScraperHealthState;
  reason: string | null;
  retryAfter: string | null;
  readyEngines: ScraperEngineKey[];
}

export const MIN_SCRAPER_TIMEOUT_MS = 90_000;
export const MAX_SCRAPER_TIMEOUT_MS = 300_000;

export function isUsageQuotaExhausted(usage?: UsageQuotaStats | null): boolean {
  if (!usage) return false;
  const hourlyExhausted =
    typeof usage.hourlyLimit === 'number' &&
    usage.hourlyLimit > 0 &&
    usage.hourlyUsed >= usage.hourlyLimit;
  const dailyExhausted =
    typeof usage.dailyLimit === 'number' &&
    usage.dailyLimit > 0 &&
    usage.dailyUsed >= usage.dailyLimit;
  return hourlyExhausted || dailyExhausted;
}

export function isEngineReady(engine?: EngineHealthTelemetry | null): boolean {
  if (!engine) return false;
  if (engine.state !== 'ready') return false;
  if (engine.circuitBreakerActive || engine.rateLimited) return false;
  if (isUsageQuotaExhausted(engine.usage)) return false;
  return true;
}

export function getEligibleEngines(health: ScraperHealthResponse): ScraperEngineKey[] {
  if (health.routingMode === 'kayak_only') {
    return ['kayak'];
  }
  if (health.routingMode === 'google_only') {
    return health.googleFailbackToKayak ? ['google', 'kayak'] : ['google'];
  }
  return ['google', 'kayak'];
}

export function evaluateScraperReadiness(
  health: ScraperHealthResponse
): ScraperReadinessEvaluation {
  if (health.paused === true || health.state === 'paused' || health.status === 'paused') {
    return {
      ready: false,
      status: 'paused',
      reason: health.statusReason || 'OpenFareScraper is globally paused',
      retryAfter: health.retryAfter ?? null,
      readyEngines: [],
    };
  }

  if (health.engines) {
    const eligible = getEligibleEngines(health);
    const readyEngines = eligible.filter((key) => isEngineReady(health.engines?.[key]));

    if (readyEngines.length > 0) {
      return {
        ready: true,
        status: 'ready',
        reason: null,
        retryAfter: null,
        readyEngines,
      };
    }

    const eligibleDetails = eligible
      .map((key) => ({ key, engine: health.engines?.[key] }))
      .filter((entry): entry is { key: ScraperEngineKey; engine: EngineHealthTelemetry } =>
        Boolean(entry.engine)
      );

    const anyCooldown = eligibleDetails.some(
      (e) => e.engine.circuitBreakerActive || e.engine.state === 'cooldown'
    );
    const status: ScraperHealthState = anyCooldown ? 'cooldown' : 'rate_limited';

    const reasons = eligibleDetails
      .map((e) => {
        const label = e.key === 'google' ? 'Google Flights' : 'KAYAK';
        return e.engine.statusReason
          ? `${label}: ${e.engine.statusReason}`
          : `${label}: ${e.engine.state}`;
      })
      .filter(Boolean);

    const retryCandidates = eligibleDetails
      .map((e) => e.engine.retryAfter)
      .filter((r): r is string => Boolean(r))
      .sort();

    return {
      ready: false,
      status,
      reason:
        reasons.length > 0
          ? reasons.join(' | ')
          : health.statusReason || 'All eligible OpenFareScraper engines are unavailable',
      retryAfter: retryCandidates[0] ?? health.retryAfter ?? null,
      readyEngines: [],
    };
  }

  // Fallback for v0.5.x responses without per-engine telemetry
  if (
    health.circuitBreakerActive === true ||
    health.state === 'cooldown' ||
    health.status === 'cooldown'
  ) {
    return {
      ready: false,
      status: 'cooldown',
      reason: health.statusReason || 'OpenFareScraper cooldown active',
      retryAfter: health.retryAfter ?? null,
      readyEngines: [],
    };
  }

  if (
    health.rateLimited === true ||
    health.state === 'rate_limited' ||
    health.status === 'rate_limited' ||
    isUsageQuotaExhausted(health.usage)
  ) {
    return {
      ready: false,
      status: 'rate_limited',
      reason: health.statusReason || 'OpenFareScraper rate limit / rolling quota reached',
      retryAfter: health.retryAfter ?? null,
      readyEngines: [],
    };
  }

  return {
    ready: true,
    status: 'ready',
    reason: null,
    retryAfter: null,
    readyEngines: ['google'],
  };
}

function getUsageRatio(usage?: UsageQuotaStats | null): number {
  if (!usage) return 0;
  const hRatio = usage.hourlyLimit > 0 ? usage.hourlyUsed / usage.hourlyLimit : 0;
  const dRatio = usage.dailyLimit > 0 ? usage.dailyUsed / usage.dailyLimit : 0;
  return Math.min(1, Math.max(hRatio, dRatio));
}

export function computeScraperBalancedUsageRatio(health: ScraperHealthResponse): number {
  const readiness = evaluateScraperReadiness(health);
  if (!readiness.ready) {
    return 1;
  }

  if (health.engines && readiness.readyEngines.length > 0) {
    const ratios = readiness.readyEngines.map((key) =>
      getUsageRatio(health.engines?.[key]?.usage)
    );
    return Math.min(...ratios);
  }

  return getUsageRatio(health.usage);
}

export function computeScraperTimeoutMs(
  health?: ScraperHealthResponse | null,
  options?: { navigationCount?: number }
): number {
  const defaultNavs =
    health?.routingMode === 'both' || health?.googleFailbackToKayak ? 2 : 1;
  const navCount = Math.max(1, Math.min(10, options?.navigationCount ?? defaultNavs));

  let maxPerNavOverheadMs = 0;
  if (health?.pacing) {
    const googleOverhead =
      (health.pacing.google?.maxJitterMs ?? 0) + (health.pacing.google?.settleDelayMs ?? 0);
    const kayakOverhead =
      (health.pacing.kayak?.maxJitterMs ?? 0) + (health.pacing.kayak?.settleDelayMs ?? 0);
    maxPerNavOverheadMs = Math.max(googleOverhead, kayakOverhead);
  }

  const perNavExecutionBudgetMs = 30_000 + maxPerNavOverheadMs;
  const queueAllowanceMs = Math.min(4, Math.max(0, health?.queueDepth ?? 0)) * 20_000;
  const estimatedMs = 20_000 + navCount * perNavExecutionBudgetMs + queueAllowanceMs;

  return Math.max(MIN_SCRAPER_TIMEOUT_MS, Math.min(MAX_SCRAPER_TIMEOUT_MS, estimatedMs));
}

export function isValidUsageQuotaStats(
  usage?: UsageQuotaStats | null
): usage is UsageQuotaStats {
  return Boolean(
    usage &&
      typeof usage.hourlyUsed === 'number' &&
      typeof usage.hourlyLimit === 'number' &&
      typeof usage.dailyUsed === 'number' &&
      typeof usage.dailyLimit === 'number'
  );
}

export function resolveScraperUsageSummary(
  health?: ScraperHealthResponse | null
): UsageQuotaStats | null {
  if (!health) return null;
  if (isValidUsageQuotaStats(health.usage)) {
    return health.usage;
  }
  if (health.engines) {
    const eligible = getEligibleEngines(health);
    let hourlyUsed = 0;
    let hourlyLimit = 0;
    let dailyUsed = 0;
    let dailyLimit = 0;
    let found = false;

    for (const key of eligible) {
      const engUsage = health.engines[key]?.usage;
      if (isValidUsageQuotaStats(engUsage)) {
        hourlyUsed += engUsage.hourlyUsed;
        hourlyLimit += engUsage.hourlyLimit;
        dailyUsed += engUsage.dailyUsed;
        dailyLimit += engUsage.dailyLimit;
        found = true;
      }
    }

    if (found) {
      return { hourlyUsed, hourlyLimit, dailyUsed, dailyLimit };
    }
  }
  return null;
}

export function getCooldownEngines(
  health?: ScraperHealthResponse | null
): ScraperEngineKey[] {
  if (!health?.engines) return [];
  return (['google', 'kayak'] as const).filter((key) => {
    const eng = health.engines?.[key];
    return Boolean(eng && (eng.circuitBreakerActive || eng.state === 'cooldown'));
  });
}

export function resolveScraperCircuitBreakerActive(
  health?: ScraperHealthResponse | null
): boolean {
  if (!health) return false;
  if (typeof health.circuitBreakerActive === 'boolean') {
    return health.circuitBreakerActive;
  }
  if (health.state === 'cooldown' || health.status === 'cooldown') {
    return true;
  }
  const eligible = getEligibleEngines(health);
  const eligibleEngines = eligible
    .map((key) => health.engines?.[key])
    .filter((eng): eng is EngineHealthTelemetry => Boolean(eng));
  return (
    eligibleEngines.length > 0 &&
    eligibleEngines.every((eng) => !isEngineReady(eng)) &&
    eligibleEngines.some((eng) => eng.circuitBreakerActive || eng.state === 'cooldown')
  );
}

export function resolveScraperRateLimited(
  health?: ScraperHealthResponse | null
): boolean {
  if (!health) return false;
  if (typeof health.rateLimited === 'boolean') {
    return health.rateLimited;
  }
  if (health.state === 'rate_limited' || health.status === 'rate_limited') {
    return true;
  }
  const readiness = evaluateScraperReadiness(health);
  return !readiness.ready && readiness.status === 'rate_limited';
}

export function formatRoutingModeLabel(mode?: ScraperRoutingMode | null): string {
  switch (mode) {
    case 'us_ca_google_else_kayak':
      return 'US/CA Google · Else KAYAK';
    case 'google_only':
      return 'Google Only';
    case 'kayak_only':
      return 'KAYAK Only';
    case 'both':
      return 'Both Engines';
    default:
      return 'Single Engine';
  }
}