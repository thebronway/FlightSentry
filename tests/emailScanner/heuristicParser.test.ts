import { describe, it, expect } from 'vitest';
import { extractHeuristicFlightEvents } from '@/services/emailScanner/heuristicParser';
import { extractPnr } from '@/services/emailScanner/parser/identityExtractor';
import { validateRequiredFlightFields } from '@/services/emailScanner/parser/aviationValidator';

describe('heuristicParser, PNR extraction & 6-field completeness gate', () => {
  it('extracts a complete booking with points + taxes from a recognized airline domain', () => {
    const html = `
      <div>Confirmation Code: H7K9M2</div>
      <div>Flight Itinerary</div>
      <table>
        <tr><td>JetBlue B6 1888</td><td>DCA → BOS</td></tr>
        <tr><td>Dec 20, 2026</td><td>8:30 AM - 10:05 AM</td></tr>
      </table>
      <div>Payment Summary</div>
      <div>Total: 15,400 TrueBlue points + $5.60</div>
    `;

    const events = extractHeuristicFlightEvents({
      fromAddress: 'reservations@jetblue.com',
      subject: 'Your JetBlue confirmation',
      emailDate: '2026-12-01T12:00:00Z',
      htmlBody: html,
      configuredPointsCurrencies: ['TrueBlue points'],
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'new_booking',
      parserSource: 'heuristic',
      pnr: 'H7K9M2',
      airline: 'B6',
      flightNumber: '1888',
      origin: 'DCA',
      destination: 'BOS',
      departureDate: '2026-12-20',
      price: 15400,
      currency: 'TrueBlue points',
      isPoints: 1,
      taxesAmount: 5.6,
      taxesCurrency: 'USD',
    });
    expect(validateRequiredFlightFields(events[0]).valid).toBe(true);
  });

  it('rejects unrecognized non-travel sender domains', () => {
    const events = extractHeuristicFlightEvents({
      fromAddress: 'billing@random-store.example',
      subject: 'Order Confirmation',
      textBody: 'Confirmation Code: AB12CD Flight DL 452 DCA -> LAX on 2026-12-20 Total $299.00',
    });

    expect(events).toHaveLength(0);
  });

  it('rejects lowercase prose and PNR stopwords like EMAIL or HOTEL', () => {
    expect(extractPnr('Confirmation code: email sent to you')).toBeNull();
    expect(extractPnr('Confirmation code: EMAIL')).toBeNull();
    expect(extractPnr('Booking reference: HOTEL')).toBeNull();
    expect(extractPnr('Record Locator: K9XZ4B')).toBe('K9XZ4B');
  });

  it('enforces the 6-field completeness gate (Origin, Dest, Date, Airline, Flight #, PNR)', () => {
    const incomplete = validateRequiredFlightFields({
      eventType: 'new_booking',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'DL',
      flightNumber: '452',
      pnr: null,
      confidence: 'medium',
      parserSource: 'heuristic',
    });

    expect(incomplete.valid).toBe(false);
    expect(incomplete.missingFields).toContain('pnr');
  });

  it('validates DJT as a valid IATA airport code in completeness checks', () => {
    const check = validateRequiredFlightFields({
      eventType: 'new_booking',
      origin: 'PBI',
      destination: 'DJT',
      departureDate: '2026-12-20',
      airline: 'DL',
      flightNumber: '452',
      pnr: 'K9XZ4B',
      confidence: 'high',
      parserSource: 'heuristic',
    });

    expect(check.valid).toBe(true);
    expect(check.missingFields).toHaveLength(0);
  });
});