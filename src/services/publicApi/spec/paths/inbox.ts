const errorResponses = {
  '400': { $ref: '#/components/responses/BadRequest' },
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
  '404': { $ref: '#/components/responses/NotFound' },
};

const idParameter = (description: string) => ({
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'integer', example: 1 },
  description,
});

const emailId = idParameter('Inbox email ID.');
const scheduleChangeId = idParameter('Schedule change ID.');
const alreadyHandled = { description: 'The schedule change was already accepted, dismissed or cleared.' };
const pairedNote =
  ' An email and a schedule change for the same flight are one Inbox item, so this also closes the other one.';

export const inboxPaths: Record<string, Record<string, unknown>> = {
  '/api/v1/inbox': {
    get: {
      tags: ['Inbox'],
      summary: 'List the Inbox',
      description:
        'Returns everything waiting in the Inbox: airline booking, schedule change and cancellation emails (`emails`), and schedule changes found by price checks (`scheduleChanges`), with the tracked flights they may apply to and the item counts.\n\n' +
        "A schedule change is a tracked flight that price checks found renumbered (`renumbered`), no longer listed (`not_listed`) or, for booked flights, moved to new times (`retimed`), after 2 checks in a row with the full Google Flights list. Each one has the flight as last seen (`previous`), a likely replacement (`suggestion`, or null), the same airline's nearest flights (`options`), and `relatedEmailId` when a schedule change or cancellation email for the flight is also in the Inbox.",
      'x-required-scope': 'read',
      responses: {
        '200': { description: 'Inbox emails, schedule changes, flights and counts.' },
        '401': { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/api/v1/inbox/emails/{id}/approve': {
    post: {
      tags: ['Inbox'],
      summary: 'Approve an Inbox email',
      description:
        'Approves a pending Inbox email (with optional field overrides) and creates or updates the matching tracked flight. For a schedule change or cancellation email, the flight\'s schedule change is closed as `email_applied`, or removed with the flight for a cancellation.' +
        pairedNote,
      'x-required-scope': 'write',
      parameters: [emailId],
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
                    'Passengers covered by the total paid when the booking creates a new flight. Defaults to the default passenger setting. Ignored when the email is matched to a tracked flight.',
                },
              },
            },
            example: {},
          },
        },
      },
      responses: {
        '200': { description: 'Email approved and applied, with the updated Inbox counts.' },
        ...errorResponses,
      },
    },
  },
  '/api/v1/inbox/emails/{id}/deny': {
    post: {
      tags: ['Inbox'],
      summary: 'Deny an Inbox email',
      description:
        'Marks a pending Inbox email as denied without changing tracked flights. For a schedule change or cancellation email, the flight\'s schedule change is dismissed too (`closedScheduleChangeIds`).' +
        pairedNote,
      'x-required-scope': 'write',
      parameters: [emailId],
      responses: {
        '200': { description: 'Email denied, with the updated Inbox counts.' },
        ...errorResponses,
      },
    },
  },
  '/api/v1/inbox/schedule-changes/{id}/accept': {
    post: {
      tags: ['Inbox'],
      summary: 'Accept a schedule change',
      description:
        "For `renumbered` and `not_listed` changes, switches the tracked flight to the suggested replacement, or to the flight named in the body, which must be the suggestion or one of the change's `options`. Price history is kept. For `retimed` changes, acknowledges the new times, which price checks already applied." +
        ' A schedule change or cancellation email for the flight is marked denied (`closedEmailId`), because its own update is not applied.' +
        pairedNote,
      'x-required-scope': 'write',
      parameters: [scheduleChangeId],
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
        '200': { description: 'Change accepted; the tracked flight now uses the chosen flight.' },
        ...errorResponses,
        '409': alreadyHandled,
      },
    },
  },
  '/api/v1/inbox/schedule-changes/{id}/dismiss': {
    post: {
      tags: ['Inbox'],
      summary: 'Dismiss a schedule change',
      description:
        'Dismisses a pending schedule change without changing the tracked flight, unless `stopTracking` is set, which also pauses it. A new one is raised only if the finding changes, such as a replacement flight appearing. A schedule change or cancellation email for the flight is denied too (`closedEmailId`).' +
        pairedNote,
      'x-required-scope': 'write',
      parameters: [scheduleChangeId],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                stopTracking: { type: 'boolean', description: 'Also pause the tracked flight.' },
              },
            },
            example: { stopTracking: true },
          },
        },
      },
      responses: {
        '200': { description: 'Change dismissed, with the updated Inbox counts.' },
        ...errorResponses,
        '409': alreadyHandled,
      },
    },
  },
};
