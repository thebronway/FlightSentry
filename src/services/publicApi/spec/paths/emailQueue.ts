export const emailQueuePaths: Record<string, Record<string, unknown>> = {
  '/api/v1/email-queue': {
    get: {
      tags: ['Inbox Emails'],
      summary: 'List pending parsed email events',
      description:
        'Returns all pending airline booking confirmation, schedule change, and cancellation items awaiting review.',
      'x-required-scope': 'read',
      responses: {
        '200': { description: 'Pending Inbox email items.' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/v1/email-queue/{id}/approve': {
    post: {
      tags: ['Inbox Emails'],
      summary: 'Approve & apply a queued email event',
      description:
        'Approves a pending Inbox email item (with optional field overrides) and creates or updates the corresponding tracked flight.',
      'x-required-scope': 'write',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Email queue item ID.',
        },
      ],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                passengers: {
                  type: 'integer',
                  minimum: 1,
                  maximum: 9,
                  description:
                    'Passengers covered by the total paid when the booking creates a new flight. Defaults to the default passenger setting. Ignored when the item is matched to a tracked flight.',
                },
              },
            },
            example: {},
          },
        },
      },
      responses: {
        '200': { description: 'Queue item approved and applied.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/api/v1/email-queue/{id}/deny': {
    post: {
      tags: ['Inbox Emails'],
      summary: 'Deny & dismiss a queued email event',
      description: 'Marks a pending Inbox email item as denied without modifying tracked flights.',
      'x-required-scope': 'write',
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer', example: 1 },
          description: 'Email queue item ID.',
        },
      ],
      responses: {
        '200': { description: 'Queue item denied.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
      },
    },
  },
};