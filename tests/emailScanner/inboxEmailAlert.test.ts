import { describe, it, expect } from 'vitest';
import type { InboxEmailItem } from '@/types';
import { formatInboxEmailAlert } from '@/services/notifications/templates/inboxEmailAlert';

describe('formatInboxEmailAlert', () => {
  it('renders multi-leg connecting chains and partner PNR in Markdown and HTML notifications', () => {
    const item: InboxEmailItem = {
      id: 14,
      accountId: 1,
      accountLabel: 'Personal Gmail',
      emailSubject: 'Your Alaska Airlines Confirmation',
      eventType: 'new_booking',
      dedupeKey: 'pnr:AS7K9M|AA|452|2026-12-20|new_booking',
      pnr: 'AS7K9M',
      operatingPnr: 'AA4P2Q',
      airline: 'AA',
      flightNumber: '452',
      legs: JSON.stringify([
        { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA4P2Q' },
        { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
      ]),
      origin: 'DCA',
      destination: 'LHR',
      tripType: 'one_way',
      departureDate: '2026-12-20',
      price: 22500,
      currency: 'Atmos Rewards points',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
      confidence: 'high',
      parserSource: 'heuristic',
      status: 'pending',
      createdAt: '2026-12-01T12:00:00.000Z',
    };

    const alert = formatInboxEmailAlert([item], 'http://localhost:4000', 'USD');

    expect(alert.body).toContain('DCA → JFK → LHR');
    expect(alert.body).toContain('AA 452 → BA 178');
    expect(alert.body).toContain('Confirmation:** AS7K9M (Partner: AA4P2Q)');
    expect(alert.htmlBody).toContain('DCA → JFK → LHR');
    expect(alert.htmlBody).toContain('AA 452 → BA 178');
    expect(alert.htmlBody).toContain('AS7K9M (Partner: AA4P2Q)');
  });
});