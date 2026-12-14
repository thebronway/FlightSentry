import { describe, it, expect } from 'vitest';
import { computeScraperBalancedUsageRatio, computeScraperTimeoutMs, evaluateScraperReadiness, MAX_SCRAPER_TIMEOUT_MS, MIN_SCRAPER_TIMEOUT_MS, ScraperHealthResponse } from '@/utils/openFareScraperHealth';

const baseDualHealth: ScraperHealthResponse = {
  status: 'ok',
  state: 'ready',
  version: '0.6.7',
  apiVersion: 'v1',
  paused: false,
  circuitBreakerActive: false,
  rateLimited: false,
  statusReason: null,
  retryAfter: null,
  queueDepth: 0,
  usage: { hourlyUsed: 4, hourlyLimit: 20, dailyUsed: 20, dailyLimit: 100 },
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
      usage: { hourlyUsed: 4, hourlyLimit: 10, dailyUsed: 20, dailyLimit: 50 },
    },
    kayak: {
      state: 'ready',
      circuitBreakerActive: false,
      rateLimited: false,
      statusReason: null,
      retryAfter: null,
      usage: { hourlyUsed: 0, hourlyLimit: 10, dailyUsed: 0, dailyLimit: 50 },
    },
  },
};

describe('openFareScraperHealth: dual-engine readiness, balanced ratio & dynamic timeouts', () => {
  it('allows scraping when Google is in cooldown but KAYAK failback is ready', () => {
    const partialCooldown: ScraperHealthResponse = {
      ...baseDualHealth,
      engines: {
        google: {
          ...baseDualHealth.engines!.google,
          state: 'cooldown',
          circuitBreakerActive: true,
          statusReason: 'Google /sorry/index challenge',
          retryAfter: '2026-12-14T18:00:00.000Z',
        },
        kayak: baseDualHealth.engines!.kayak,
      },
    };

    const readiness = evaluateScraperReadiness(partialCooldown);
    expect(readiness.ready).toBe(true);
    expect(readiness.readyEngines).toEqual(['kayak']);
    expect(computeScraperBalancedUsageRatio(partialCooldown)).toBe(0);
  });

  it('blocks scraping when google_only has failback disabled and Google is in cooldown', () => {
    const googleBlocked: ScraperHealthResponse = {
      ...baseDualHealth,
      routingMode: 'google_only',
      googleFailbackToKayak: false,
      engines: {
        google: {
          ...baseDualHealth.engines!.google,
          state: 'cooldown',
          circuitBreakerActive: true,
          statusReason: 'Cooldown active',
          retryAfter: '2026-12-14T18:00:00.000Z',
        },
        kayak: baseDualHealth.engines!.kayak,
      },
    };

    const readiness = evaluateScraperReadiness(googleBlocked);
    expect(readiness.ready).toBe(false);
    expect(readiness.status).toBe('cooldown');
    expect(readiness.retryAfter).toBe('2026-12-14T18:00:00.000Z');
    expect(computeScraperBalancedUsageRatio(googleBlocked)).toBe(1);
  });

  it('respects global remote pause even when per-engine states are ready', () => {
    const paused = evaluateScraperReadiness({
      ...baseDualHealth,
      paused: true,
      state: 'paused',
      status: 'paused',
      statusReason: 'Maintenance window',
    });

    expect(paused.ready).toBe(false);
    expect(paused.status).toBe('paused');
    expect(paused.reason).toContain('Maintenance window');
  });

  it('scales HTTP timeouts dynamically from pacing, navigation counts, and queue depth within bounds', () => {
    const singleNav = computeScraperTimeoutMs(baseDualHealth, { navigationCount: 1 });
    expect(singleNav).toBe(MIN_SCRAPER_TIMEOUT_MS);

    const multiNav = computeScraperTimeoutMs(
      { ...baseDualHealth, queueDepth: 2 },
      { navigationCount: 4 }
    );
    expect(multiNav).toBeGreaterThan(MIN_SCRAPER_TIMEOUT_MS);
    expect(multiNav).toBeLessThanOrEqual(MAX_SCRAPER_TIMEOUT_MS);

    const extremeNav = computeScraperTimeoutMs(
      { ...baseDualHealth, queueDepth: 10 },
      { navigationCount: 10 }
    );
    expect(extremeNav).toBe(MAX_SCRAPER_TIMEOUT_MS);
  });
});