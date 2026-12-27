const alertIdParameter = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer', example: 1 },
  description: 'Schedule change alert ID.',
};

export const scheduleAlertPaths: Record<string, Record<string, unknown>> = {
  '/api/v1/schedule-alerts': {
    get: {
      tags: ['Schedule Changes'],
      summary: 'List pending schedule change alerts',
      description:
        'Returns tracked flights that price checks found renumbered (`renumbered`), no longer listed (`not_listed`) or, for booked flights, moved to new times (`retimed`). Alerts are raised after 2 checks in a row with the full Google Flights list. Each alert has the flight as last seen (`previous`), a likely replacement (`suggestion`, or null), the same airline\'s nearest flights (`options`), and `relatedEmailItemId` when a schedule change or cancellation email for the flight is waiting in the Inbox.',
      'x-required-scope': 'read',
      responses: {
        '200': { description: 'Pending schedule change alerts and their count.' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/v1/schedule-alerts/{id}/accept': {
    post: {
      tags: ['Schedule Changes'],
      summary: 'Accept a schedule change alert',
      description:
        'For `renumbered` and `not_listed` alerts, switches the tracked flight to the suggested replacement, or to the flight named in the body, which must be the suggestion or one of the alert\'s `options`. Price history is kept. For `retimed` alerts, acknowledges the new times, which price checks already applied.',
      'x-required-scope': 'write',
      parameters: [alertIdParameter],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['airline', 'flightNumber'],
              properties: {
                airline: { type: 'string', pattern: '^[A-Za-z0-9]{2}$', example: 'UA' },
                flightNumber: { type: 'string', pattern: '^\\d{1,5}$', example: '1434' },
              },
            },
            example: { airline: 'UA', flightNumber: '1434' },
          },
        },
      },
      responses: {
        '200': { description: 'Alert accepted; the tracked flight now uses the chosen flight.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
        '409': { description: 'The alert was already accepted, dismissed or cleared.' },
      },
    },
  },
  '/api/v1/schedule-alerts/{id}/dismiss': {
    post: {
      tags: ['Schedule Changes'],
      summary: 'Dismiss a schedule change alert',
      description:
        'Dismisses a pending alert without changing the tracked flight. A new alert is raised only if the finding changes, such as a replacement flight appearing.',
      'x-required-scope': 'write',
      parameters: [alertIdParameter],
      responses: {
        '200': { description: 'Alert dismissed.' },
        '400': { $ref: '#/components/responses/BadRequest' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { $ref: '#/components/responses/Forbidden' },
        '404': { $ref: '#/components/responses/NotFound' },
        '409': { description: 'The alert was already accepted, dismissed or cleared.' },
      },
    },
  },
};
