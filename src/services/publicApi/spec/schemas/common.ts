export const commonSecuritySchemes: Record<string, unknown> = {
  BearerAuth: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'fss_live_<64-hex>',
    description: 'Pass API key as `Authorization: Bearer fss_live_...`',
  },
  ApiKeyAuth: {
    type: 'apiKey',
    in: 'header',
    name: 'X-API-Key',
    description: 'Pass API key in the `X-API-Key` header.',
  },
};

export const commonResponses: Record<string, unknown> = {
  BadRequest: {
    description: 'Validation or request error.',
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorEnvelope' },
      },
    },
  },
  Unauthorized: {
    description: 'Missing, invalid, expired, or revoked API key.',
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorEnvelope' },
      },
    },
  },
  Forbidden: {
    description: 'API key lacks the required scope (`read`, `write`, or `admin`).',
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorEnvelope' },
      },
    },
  },
  NotFound: {
    description: 'Resource not found.',
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorEnvelope' },
      },
    },
  },
  RateLimited: {
    description: 'Per-key rate limit, provider quota limit, or circuit breaker active.',
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorEnvelope' },
      },
    },
  },
};

export const commonSchemas: Record<string, unknown> = {
  ErrorEnvelope: {
    type: 'object',
    required: ['error'],
    properties: {
      error: {
        type: 'object',
        required: ['code', 'message'],
        properties: {
          code: { type: 'string', example: 'unauthorized' },
          message: { type: 'string', example: 'API key required.' },
          details: {},
        },
      },
    },
  },
};