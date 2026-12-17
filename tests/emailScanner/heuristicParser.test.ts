import { describe, it, expect } from 'vitest';
import { extractHeuristicFlightEvents } from '@/services/emailScanner/heuristicParser';
import { classifyEmailEventWithTrace, extractPnr } from '@/services/emailScanner/parser/identityExtractor';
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

  it('classifies JetBlue booking confirmation with Change/Cancel Policy & cancellation fee footer as new_booking (not cancellation)', () => {
    const subject = 'JetBlue booking confirmation for BRIAN K  CONWAY - QBPEVF';
    const textBody = [
      'Check out the details for your trip on December 9',
      "You're all set to jet.",
      'Your Flight Itinerary',
      'Your JetBlue confirmation code is QBPEVF',
      'BOS DCA JetBlue Flight 2055',
      'Wed, Dec 9 4:10pm Terminal: C - Wed, Dec 9 6:00pm',
      'Your Traveler Details',
      'BRIAN K CONWAY',
      'Boston BOS Washington DCA',
      'Ticket number: 2792124260539',
      'Flight #: 2055',
      'Fare / Cabin: Main / Main',
      'Change made easy.',
      'Stay safe from fraud–use only jetblue.com or the JetBlue app to change or cancel your flights.',
      'JetBlue Change/Cancel Policy: If your booking was made 7 days in advance, you have 24 hours from the time the booking was made to cancel your flight and receive a full refund to your original form of payment, without a cancellation fee.',
      'Main Base, EvenMore Base, BlueFirst Base and Mint Base fares are subject to a $150 fee for changes and cancellations. No change or cancel fees for all other fares.',
      'TERMS AND CONDITIONS OF TRANSPORTATION: These documents contain important terms and conditions, including conditions governing refunds, delays, cancellations, and denied boarding.',
    ].join('\n');

    const events = extractHeuristicFlightEvents({
      fromAddress: '"JetBlue" <jetblueairways@needtoknow.jetblue.com>',
      subject,
      emailDate: '2026-12-08T12:21:02Z',
      textBody,
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'new_booking',
      pnr: 'QBPEVF',
      airline: 'B6',
      flightNumber: '2055',
      origin: 'BOS',
      destination: 'DCA',
      departureDate: '2026-12-09',
      departureTime: '16:10',
      arrivalTime: '18:00',
    });

    const trace = classifyEmailEventWithTrace(subject, textBody);
    expect(trace.eventType).toBe('new_booking');
    expect(trace.decidingRule).toBe('subject_booking_confirmation');
    expect(trace.boilerplateCutHeading).toMatch(/Change\/Cancel Policy/i);
    expect(trace.suppressedBoilerplateSignals.length).toBeGreaterThan(0);
  });

  it('still classifies genuine subject and body cancellation notices as cancellation', () => {
    const explicitCancelSubject = classifyEmailEventWithTrace(
      'JetBlue flight cancellation confirmation - QBPEVF',
      'Your reservation QBPEVF for BOS -> DCA on Dec 9 has been cancelled.'
    );
    expect(explicitCancelSubject.eventType).toBe('cancellation');
    expect(explicitCancelSubject.decidingRule).toBe('subject_cancellation');

    const genericSubjectHeroCancel = classifyEmailEventWithTrace(
      'Important update regarding your JetBlue itinerary - QBPEVF',
      'Your flight 2055 from BOS to DCA on Dec 9 has been cancelled due to weather. Confirmation code: QBPEVF.'
    );
    expect(genericSubjectHeroCancel.eventType).toBe('cancellation');
    expect(genericSubjectHeroCancel.decidingRule).toBe('body_cancellation');
  });

  it('isolates per-segment airports and detects Alaska Atmos Rewards partner award points + cash taxes/fees', () => {
    const html = `
      <div>Alaska Airlines Confirmation Code: AS7K9M</div>
      <div>American Airlines Confirmation Code: AA4P2Q</div>
      <div>Trip Summary: DCA → LHR</div>
      <div>Atmos Rewards points redeemed: 22,500</div>
      <div>Flight Itinerary</div>
      <table>
        <tr><td>Flight 1:</td><td>AA 452</td><td>Dec 20, 2026</td><td>Washington (DCA)</td><td>New York (JFK)</td><td>3:30 PM - 5:00 PM</td></tr>
        <tr><td>Flight 2:</td><td>BA 178</td><td>Dec 20, 2026</td><td>New York (JFK)</td><td>London (LHR)</td><td>7:45 PM - 7:55 AM</td></tr>
      </table>
      <div>Payment Summary</div>
      <div>Base Fare: $0.00</div>
      <div>Taxes and government fees: $13.10</div>
      <div>Partner award booking fee: $12.50</div>
      <div>Total charged: $25.60</div>
    `;

    const events = extractHeuristicFlightEvents({
      fromAddress: 'confirmations@alaskaair.com',
      subject: 'Your Alaska Airlines confirmation - AS7K9M',
      emailDate: '2026-12-01T12:00:00Z',
      htmlBody: html,
      configuredPointsCurrencies: ['Atmos Rewards points'],
    });

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      pnr: 'AS7K9M',
      operatingPnr: 'AA4P2Q',
      airline: 'AA',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'JFK',
      price: 22500,
      currency: 'Atmos Rewards points',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
    });
    expect(events[1]).toMatchObject({
      pnr: 'AS7K9M',
      airline: 'BA',
      flightNumber: '178',
      origin: 'JFK',
      destination: 'LHR',
    });
  });

  it('stages partner award emails omitting exact points as isPoints=1 with price=null and taxesAmount pre-filled', () => {
    const html = `
      <div>Alaska Airlines Confirmation Code: AS9X2P</div>
      <div>Flight Itinerary</div>
      <div>Flight 1: AS 443 | Dec 20, 2026 | BWI → SEA | 8:15 AM - 11:25 AM</div>
      <div>Payment Summary</div>
      <div>Partner award booking fee: $12.50</div>
      <div>Taxes and fees: $13.10</div>
      <div>Total: $25.60</div>
    `;

    const events = extractHeuristicFlightEvents({
      fromAddress: 'confirmations@alaskaair.com',
      subject: 'Your Alaska Airlines award confirmation - AS9X2P',
      emailDate: '2026-12-01T12:00:00Z',
      htmlBody: html,
      configuredPointsCurrencies: ['Atmos Rewards points'],
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      pnr: 'AS9X2P',
      isPoints: 1,
      price: null,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
    });
  });
});