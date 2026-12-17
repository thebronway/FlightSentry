export const flightPaths: Record<string, Record<string, unknown>> = {
  '/api/v1/flights': {
    get: {
      tags: ['Flights'],
      summary: 'List tracked flights',
      description:
        'Returns all tracked flights matching optional query filters, including normalized price summary metrics (`currentPrice`, `baselinePrice`, `purchasePrice`, `allTimeLow`, `allTimeHigh`, `priceDelta`, `priceDeltaPercent`) and `nonstop` vs `withStops` floor breakdown.',
      'x-required-scope': 'read',
      parameters: [
        {
          name: 'status',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['Watching', 'Booked', 'Past'] },
          description: 'Filter by flight lifecycle status.',
        },
        {
          name: 'isPaused',
          in: 'query',
          required: false,
          schema: { type: 'boolean' },
          description: 'Filter by paused state (`true` or `false`).',
        },
        {
          name: 'searchMode',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['Route', 'FlightNumber'] },
          description: 'Filter by tracking mode.',
        },
        {
          name: 'airline',
          in: 'query',
          required: false,
          schema: { type: 'string', example: 'DL' },
          description: 'Filter by 2-character IATA operating or booking carrier code.',
        },
        {
          name: 'origin',
          in: 'query',
          required: false,
          schema: { type: 'string', example: 'JFK' },
          description: 'Filter by origin IATA airport or metro code.',
        },
        {
          name: 'destination',
          in: 'query',
          required: false,
          schema: { type: 'string', example: 'LAX' },
          description: 'Filter by destination IATA airport or metro code.',
        },
        {
          name: 'isManual',
          in: 'query',
          required: false,
          schema: { type: 'boolean' },
          description: 'Filter by manual/points tracking mode (`true` or `false`).',
        },
        {
          name: 'currency',
          in: 'query',
          required: false,
          schema: { type: 'string', example: 'USD' },
          description: 'Filter by currency or loyalty points label.',
        },
      ],
      responses: {
        '200': {
          description: 'List of tracked flights.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  flights: { type: 'array', items: { $ref: '#/components/schemas/FlightSummary' } },
                  count: { type: 'integer' },
                  defaultCurrency: { type: 'string' },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
    post: {
      tags: ['Flights'],
      summary: 'Create a tracked route or flight',
      description:
        'Creates a watched route, watched flight, or booked flight (cash automated, cash manual, or points/miles). By default runs an immediate live price check unless `runInitialCheck` is `false` or the flight uses Manual/Points tracking.',
      'x-required-scope': 'write',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/CreateFlightRequest' },
            example: {
              searchMode: 'FlightNumber',
              origin: 'JFK',
              destination: 'LAX',
              departureDate: '2026-12-20',
              airline: 'DL',
              flightNumber: '452',
              cabinClass: 'economy',
              fareTier: 'Standard',
              baselinePrice: 349,
              targetPrice: 280,
              runInitialCheck: false,
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Flight created.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  flight: { $ref: '#/components/schemas/FlightSummary' },
                  initialCheckExecuted: { type: 'boolean' },
                  providerUsed: { type: ['string', 'null'] },
                  scraperEngine: { type: ['string', 'null'], enum: ['google', 'kayak', 'both', null] },
                  degradedFilters: {
                      type: 'array',
                      items: {
                        type: 'string',
                        enum: ['exclude_basic_economy', 'carry_on_bags', 'checked_bags'],
                      },
                    },
                    standardFareEstimated: { type: 'boolean' },
                  },
                },
              },
            },
          },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '429': { $ref: '#/components/responses/RateLimited' },
      },
    },
  },
  '/api/v1/flights/{id}': {
    get: {
      tags: ['Flights'],
      summary: 'Get full flight details & price history',
      description:
        'Returns complete flight metadata (including `bookingAirline`, alliances, co-location clusters, alert thresholds, schedule cadence, and competitor carrier breakdowns) alongside paginated `price_history` records.',
      'x-required-scope': 'read',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Numeric flight ID.',
        },
        {
          name: 'limit',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
          description: 'Maximum price history records to return.',
        },
        {
          name: 'offset',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 0, default: 0 },
          description: 'Offset into the price history list.',
        },
      ],
      responses: {
        '200': {
          description: 'Detailed flight payload and paginated history.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  flight: { $ref: '#/components/schemas/FlightDetail' },
                  priceHistory: {
                    type: 'object',
                    properties: {
                      items: { type: 'array', items: { $ref: '#/components/schemas/PriceHistoryEntry' } },
                      total: { type: 'integer' },
                      limit: { type: 'integer' },
                      offset: { type: 'integer' },
                      hasMore: { type: 'boolean' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
    patch: {
      tags: ['Flights'],
      summary: 'Update flight settings or pause/resume',
      description:
        'Partially updates flight settings, alert thresholds, notes, pause state (`isPaused`), or lifecycle status (`Watching`, `Booked`, `Past`). Enforces Manual and Points pause guards.',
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
            schema: { $ref: '#/components/schemas/UpdateFlightRequest' },
            example: {
              isPaused: 1,
              targetPrice: 275,
              notes: 'Paused via Public API',
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Updated flight summary.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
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
      },
    },
    delete: {
      tags: ['Flights'],
      summary: 'Delete a tracked flight',
      description: 'Permanently deletes a tracked flight and its associated price history records.',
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
          description: 'Flight deleted.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  deleted: { type: 'boolean', example: true },
                  id: { type: 'integer' },
                },
              },
            },
          },
        },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
};