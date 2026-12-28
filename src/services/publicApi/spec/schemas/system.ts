export const systemSchemas: Record<string, unknown> = {
  ProviderLastCheck: {
    type: ['object', 'null'],
    properties: {
      status: { type: 'string' },
      statusCode: { type: ['integer', 'null'] },
      errorMessage: { type: ['string', 'null'] },
      durationMs: { type: ['integer', 'null'] },
      queriedAt: { type: 'string', format: 'date-time' },
    },
  },
  RollingQuotaWindow: {
    type: 'object',
    properties: {
      used: { type: 'integer' },
      limit: { type: 'integer' },
      remaining: { type: ['integer', 'null'] },
    },
  },
  OpenFareScraperEngineHealth: {
    type: ['object', 'null'],
    properties: {
      state: { type: 'string', enum: ['ready', 'rate_limited', 'cooldown', 'paused'] },
      circuitBreakerActive: { type: 'boolean' },
      rateLimited: { type: 'boolean' },
      statusReason: { type: ['string', 'null'] },
      retryAfter: { type: ['string', 'null'] },
      rollingQuotas: {
        type: 'object',
        properties: {
          hourly: { $ref: '#/components/schemas/RollingQuotaWindow' },
          daily: { $ref: '#/components/schemas/RollingQuotaWindow' },
        },
      },
    },
  },
  OpenFareScraperHealth: {
    type: ['object', 'null'],
    properties: {
      reachable: { type: 'boolean' },
      state: { type: ['string', 'null'], enum: ['ready', 'rate_limited', 'cooldown', 'paused', null] },
      status: { type: ['string', 'null'], enum: ['ok', 'rate_limited', 'cooldown', 'paused', null] },
      remotePaused: { type: ['boolean', 'null'] },
      circuitBreakerActive: { type: ['boolean', 'null'] },
      rateLimited: { type: ['boolean', 'null'] },
      statusReason: { type: ['string', 'null'] },
      retryAfter: { type: ['string', 'null'] },
      queueDepth: { type: ['integer', 'null'] },
      version: { type: ['string', 'null'] },
      latestVersion: { type: ['string', 'null'] },
      updateAvailable: { type: ['boolean', 'null'] },
      versionStatus: { type: ['string', 'null'], enum: ['supported', 'outdated', 'unsupported', null] },
      versionMessage: { type: ['string', 'null'] },
      routingMode: {
        type: ['string', 'null'],
        enum: ['us_ca_google_else_kayak', 'google_only', 'kayak_only', 'both', null],
      },
      googleFailbackToKayak: { type: ['boolean', 'null'] },
      pacing: { type: ['object', 'null'] },
      engines: {
        type: ['object', 'null'],
        properties: {
          google: { $ref: '#/components/schemas/OpenFareScraperEngineHealth' },
          kayak: { $ref: '#/components/schemas/OpenFareScraperEngineHealth' },
        },
      },
      rollingQuotas: {
        type: ['object', 'null'],
        properties: {
          hourly: { $ref: '#/components/schemas/RollingQuotaWindow' },
          daily: { $ref: '#/components/schemas/RollingQuotaWindow' },
        },
      },
      error: { type: ['string', 'null'] },
    },
  },
  SystemStatus: {
    type: 'object',
    properties: {
      version: { type: 'string' },
      timezone: { type: 'string' },
      activeCurrency: { type: 'string' },
      pointsCurrencies: { type: 'array', items: { type: 'string' } },
      globalPause: { type: 'boolean' },
      availability: {
        type: 'object',
        properties: {
          configured: { type: 'boolean' },
          available: { type: 'boolean' },
          allPaused: { type: 'boolean' },
          quotaExhausted: { type: 'boolean' },
          reason: { type: ['string', 'null'] },
        },
      },
      circuitBreaker: { type: 'object' },
      flightCounts: { type: 'object' },
      inbox: {
        type: 'object',
        properties: {
          emailScannerEnabled: { type: 'boolean' },
          counts: { $ref: '#/components/schemas/InboxCounts' },
        },
      },
      providers: {
        type: 'object',
        properties: {
          strategyMode: { type: 'string' },
          priorityOrder: { type: 'array', items: { type: 'string' } },
          serpapi: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              paused: { type: 'boolean' },
              configured: { type: 'boolean' },
              quotaMode: { type: 'string' },
              quota: { type: 'integer' },
              used: { type: 'integer' },
              remaining: { type: ['integer', 'null'] },
              resetDate: { type: ['string', 'null'] },
              lastCheck: { $ref: '#/components/schemas/ProviderLastCheck' },
            },
          },
          searchapi: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              paused: { type: 'boolean' },
              configured: { type: 'boolean' },
              quotaMode: { type: 'string' },
              quota: { type: 'integer' },
              used: { type: 'integer' },
              remaining: { type: ['integer', 'null'] },
              resetDate: { type: ['string', 'null'] },
              lastCheck: { $ref: '#/components/schemas/ProviderLastCheck' },
            },
          },
          openfareScraper: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              paused: { type: 'boolean' },
              configured: { type: 'boolean' },
              prioritizeFirst: { type: 'boolean' },
              used: { type: 'integer' },
              lastCheck: { $ref: '#/components/schemas/ProviderLastCheck' },
              health: { $ref: '#/components/schemas/OpenFareScraperHealth' },
            },
          },
        },
      },
    },
  },
};