export const flightActionPaths: Record<string, Record<string, unknown>> = {
  '/api/v1/flights/{id}/check': {
    post: {
      tags: ['Flight Actions'],
      summary: 'Trigger an immediate live price check',
      description:
        'Executes an on-demand fare search across active data sources (respecting global pause, circuit breaker, provider quotas, and Manual/Points locks), evaluates alert rules, and returns the updated price, provider used, and next scheduled check timestamp.',
      'x-required-scope': 'write',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Numeric flight ID.',
        },
      ],
      responses: {
        '200': {
          description: 'Price check completed.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  status: { type: 'string' },
                  price: { type: ['number', 'null'] },
                  previousPrice: { type: 'number' },
                  providerUsed: { type: ['string', 'null'] },
                  nextCheckAt: { type: 'string', format: 'date-time' },
                  flight: { $ref: '#/components/schemas/FlightSummary' },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
  '/api/v1/flights/{id}/history': {
    post: {
      tags: ['Flight Actions'],
      summary: 'Log a manual price check or competitor entry',
      description:
        'Records a manual cash/points fare observation or competing carrier flight onto an existing flight timeline.',
      'x-required-scope': 'write',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Numeric flight ID.',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/LogHistoryRequest' },
            example: {
              airline: 'B6',
              flightNumber: '123',
              price: 315,
            },
          },
        },
      },
      responses: {
        '201': { description: 'History entry recorded.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/v1/flights/{id}/convert': {
    post: {
      tags: ['Flight Actions'],
      summary: 'Convert a Watching flight to Booked',
      description:
        'Transitions a `Watching` flight to `Booked` in place with `purchasePrice`, `airline`, `flightNumber`, and optional `pnr`, preserving existing historical price checks.',
      'x-required-scope': 'write',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Numeric flight ID.',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ConvertFlightRequest' },
            example: {
              purchasePrice: 315,
              airline: 'B6',
              flightNumber: '123',
              pnr: 'ABC123',
            },
          },
        },
      },
      responses: {
        '200': { description: 'Flight converted to Booked.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/v1/flights/{id}/rebook': {
    post: {
      tags: ['Flight Actions'],
      summary: 'Log a post-booking rebook or fare credit',
      description:
        'Updates a `Booked` flight with a new lower fare (`newPrice`), preserves `originalPurchasePrice`, calculates `creditClaimed`, and records a milestone entry in `price_history`.',
      'x-required-scope': 'write',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Numeric flight ID.',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/RebookFlightRequest' },
            example: {
              newPrice: 279,
              pnr: 'ABC123',
            },
          },
        },
      },
      responses: {
        '200': { description: 'Rebook adjustment recorded.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/v1/flights/cleanup-past': {
    post: {
      tags: ['Flight Actions'],
      summary: 'Purge archived Past flights',
      description:
        'Deletes archived `Past` flights either across all past flights (`{"scope":"all"}`) or older than a retention window (`{"scope":"retention","retentionDays":30}`). Requires the `admin` scope.',
      'x-required-scope': 'admin',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/CleanupPastRequest' },
            example: {
              scope: 'retention',
              retentionDays: 30,
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Past flights purged.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  deletedCount: { type: 'integer' },
                  remainingPastCount: { type: 'integer' },
                  cutoffDate: { type: ['string', 'null'] },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
  '/api/v1/flights/lookup-route': {
    post: {
      tags: ['Flight Actions'],
      summary: 'Resolve airport pair(s) for a flight number',
      description:
        'Resolves origin and destination IATA airport pair(s) for a given 2-character airline code and numeric flight number.',
      'x-required-scope': 'read',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/RouteLookupRequest' },
            example: {
              airline: 'DL',
              flightNumber: '452',
            },
          },
        },
      },
      responses: {
        '200': { description: 'Resolved route(s).' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
};