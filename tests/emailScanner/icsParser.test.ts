import { describe, it, expect } from 'vitest';
import { extractIcsFlightEvents } from '@/services/emailScanner/icsParser';

describe('extractIcsFlightEvents', () => {
  it('parses standard VEVENT flight itinerary from .ics attachment', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'SUMMARY:Flight UA 882 DCA - ORD',
      'DESCRIPTION:Confirmation Code: Q7W8E9',
      'DTSTART:20261218T134500Z',
      'DTEND:20261218T155500Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const events = extractIcsFlightEvents([ics], 'United Itinerary', '', '2026-12-01T10:00:00Z');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'new_booking',
      parserSource: 'ics',
      airline: 'UA',
      flightNumber: '882',
      origin: 'DCA',
      destination: 'ORD',
      departureDate: '2026-12-18',
      departureTime: '13:45',
      arrivalTime: '15:55',
      pnr: 'Q7W8E9',
    });
  });

  it('classifies METHOD:CANCEL .ics payloads as cancellation events', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'METHOD:CANCEL',
      'BEGIN:VEVENT',
      'STATUS:CANCELLED',
      'SUMMARY:Flight AA 210 JFK -> LAX',
      'DESCRIPTION:Record Locator: Z9Y8X7',
      'DTSTART:20261224T160000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const events = extractIcsFlightEvents([ics], 'Trip Cancelled', '');
    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('cancellation');
    expect(events[0].pnr).toBe('Z9Y8X7');
  });

  it('ignores non-IATA 3-letter tokens when extracting airport pairs from .ics summaries', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'SUMMARY:Flight DL 452 ZZZ -> QQQ (DCA) to (LAX)',
      'DESCRIPTION:Confirmation Code: K9XZ4B',
      'DTSTART:20261220T130000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const events = extractIcsFlightEvents([ics], 'Delta Itinerary', '');
    expect(events).toHaveLength(1);
    expect(events[0].origin).toBe('DCA');
    expect(events[0].destination).toBe('LAX');
  });
});