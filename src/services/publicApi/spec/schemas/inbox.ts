export const inboxSchemas: Record<string, unknown> = {
  InboxCounts: {
    type: 'object',
    description: 'Items waiting in the Inbox.',
    required: ['emails', 'scheduleChanges', 'total'],
    properties: {
      emails: { type: 'integer', minimum: 0, description: 'Pending airline emails.' },
      scheduleChanges: { type: 'integer', minimum: 0, description: 'Schedule changes found by price checks.' },
      total: {
        type: 'integer',
        minimum: 0,
        description: 'Inbox items. An email and a schedule change for the same flight are one item.',
      },
    },
  },
};
