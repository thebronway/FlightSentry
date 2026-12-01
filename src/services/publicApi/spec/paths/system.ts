export const systemPaths: Record<string, Record<string, unknown>> = {
  '/api/v1/system/status': {
    get: {
      tags: ['System'],
      summary: 'Get instance status, data-source health & rolling quotas',
      description:
        'Returns the FlightSentry version, active currency, configured points currencies, overall data-source availability, global pause/circuit-breaker state, flight counts, recent per-provider status/error summaries, and live OpenFareScraper health, version status, and rolling hourly/daily quotas.',
      'x-required-scope': 'read',
      responses: {
        '200': {
          description: 'Sanitized system telemetry.',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SystemStatus' },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/v1/openapi.json': {
    get: {
      tags: ['System'],
      summary: 'Retrieve OpenAPI 3.1 specification',
      description: 'Returns this machine-readable OpenAPI 3.1 JSON document.',
      'x-required-scope': 'read',
      responses: {
        '200': { description: 'OpenAPI 3.1 JSON specification.' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
};