import { describe, it, expect } from 'vitest';
import { coalesceConnectingEmailEvents } from '@/services/emailScanner/connectingCoalescer';
import { extractHeuristicFlightEvents } from '@/services/emailScanner/heuristicParser';
import { classifyEmailEventWithTrace, extractPartnerPnrs, extractPnr } from '@/services/emailScanner/parser/identityExtractor';
import { validateRequiredFlightFields } from '@/services/emailScanner/parser/aviationValidator';
import { resolvePointsCurrencyLabel } from '@/services/emailScanner/pointsMatcher';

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

  it('extracts parenthesized carrier PNRs and maps multi-carrier partner locators per leg without leaking primary PNR', () => {
    expect(extractPnr('Confirmation Code (AS): JLRVLK')).toBe('JLRVLK');
    expect(extractPnr('Booking Reference (British Airways): BA8888')).toBe('BA8888');

    const partnerResult = extractPartnerPnrs(
      [
        'Confirmation Code (AS): AS7K9M',
        'Confirmation Code (AA): AA4P2Q',
        'Booking Reference (British Airways): BA8888',
      ].join('\n'),
      'AS7K9M',
      'AS'
    );
    expect(partnerResult).toEqual({
      operatingPnr: 'AA4P2Q',
      byCarrier: {
        AA: 'AA4P2Q',
        BA: 'BA8888',
      },
    });

    const prosePartner = extractPartnerPnrs(
      'Check in on American Airlines website using your American Airlines confirmation code FAPMKH within 24 hours of your flight.',
      'JLRVLK',
      'AS'
    );
    expect(prosePartner).toEqual({
      operatingPnr: 'FAPMKH',
      byCarrier: {
        AA: 'FAPMKH',
      },
    });

    const html = `
      <div>Confirmation Code (AS): AS7K9M</div>
      <div>Confirmation Code (AA): AA4P2Q</div>
      <div>Confirmation Code (British Airways): BA8888</div>
      <div>Trip details</div>
      <div>Flight 1 · Dec 20, 2026</div>
      <div>AA 452 · DCA → JFK · 3:30 PM - 5:00 PM</div>
      <div>Flight 2 · Dec 20, 2026</div>
      <div>BA 178 · JFK → LHR · 7:45 PM - 7:55 AM</div>
      <div>Fare Summary</div>
      <div>Total paid: $685.00</div>
    `;

    const events = extractHeuristicFlightEvents({
      fromAddress: 'confirmations@alaskaair.com',
      subject: 'Your confirmation - AS7K9M',
      emailDate: '2026-12-01T12:00:00Z',
      htmlBody: html,
    });

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      pnr: 'AS7K9M',
      operatingPnr: 'AA4P2Q',
      airline: 'AA',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'JFK',
      price: 685,
    });
    expect(events[1]).toMatchObject({
      pnr: 'AS7K9M',
      operatingPnr: 'BA8888',
      airline: 'BA',
      flightNumber: '178',
      origin: 'JFK',
      destination: 'LHR',
    });

    const coalesced = coalesceConnectingEmailEvents(events);
    expect(coalesced).toHaveLength(1);
    expect(coalesced[0].operatingPnr).toBe('AA4P2Q');
    expect(coalesced[0].legs).toEqual([
      { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA4P2Q' },
      { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
    ]);
  });

  it('parses ordinal Flight 1 / Flight 2 leg headers, post-verb loyalty redemption, and partner PNR without fabricating Flight #1 or #2', () => {
    expect(
      resolvePointsCurrencyLabel({
        detectedProgramLabel: 'Atmos Rewards',
        airlineCode: 'AS',
        configuredCurrencies: ['Atmos miles'],
      })
    ).toBe('Atmos miles');

    const textBody = [
      '---------- Forwarded message ---------',
      'From: Alaska Airlines Reservation <reservation@email.alaskaair.com>',
      'Date: Wed, Dec 16, 2026 at 2:24 AM',
      'Subject: Your flight is booked: JLRVLK to London on 06/02/2027',
      '',
      '[{"@context":"https://schema.org","@type":"FlightReservation","reservationId":"JLRVLK"}]',
      'Confirmation code:',
      'JLRVLK',
      'DCA → LHR',
      'Departure date: Jun 2 at 6:00 AM',
      'Check-in and check bags with American Airlines',
      'Check in: Check in on American Airlines website using your American Airlines confirmation code FAPMKH within 24 hours of your flight.',
      'Trip details',
      'Confirmation code',
      'JLRVLK',
      'Flight 1 . Wed Jun 02',
      'American Airlines',
      'AA 4551 . Embraer 175',
      'DCA',
      'JFK',
      'Washington',
      'New York',
      '6:00 AM',
      '7:30 AM',
      'Wed Jun 02',
      'Class: T COACH',
      'Next flight',
      'Flight 2 . Wed Jun 02',
      'American Airlines',
      'AA 1535 . Boeing 787-9',
      'JFK',
      'LHR',
      'New York',
      'London',
      '8:50 AM',
      '9:00 PM',
      'Wed Jun 02',
      'Class: T COACH',
      'Summary of airfare charges',
      'Fare breakdown',
      'Base fare and surcharges',
      '$0.00',
      'Taxes and other fees',
      '$5.60',
      'Partner award fee',
      '$20.00',
      'Total charges for air travel',
      '$25.60',
      '$25.60 to be charged to the VISA card held by Traveler One on Dec 16, 2026.',
      '22500 points have been redeemed from Atmos Rewards Account #100200300.',
    ].join('\n');

    const events = extractHeuristicFlightEvents({
      fromAddress: 'traveler@example.com',
      subject: 'Fwd: Your flight is booked: JLRVLK to London on 06/02/2027',
      emailDate: '2026-12-16T08:24:46Z',
      textBody,
      configuredPointsCurrencies: ['Atmos miles'],
    });

    expect(events).toHaveLength(2);
    expect(events.map((e) => `${e.airline} ${e.flightNumber}`)).toEqual(['AA 4551', 'AA 1535']);
    expect(events[0]).toMatchObject({
      eventType: 'new_booking',
      pnr: 'JLRVLK',
      operatingPnr: 'FAPMKH',
      airline: 'AA',
      flightNumber: '4551',
      origin: 'DCA',
      destination: 'JFK',
      departureDate: '2027-06-02',
      departureTime: '06:00',
      arrivalTime: '07:30',
      price: 22500,
      currency: 'Atmos miles',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
    });
    expect(events[1]).toMatchObject({
      eventType: 'new_booking',
      pnr: 'JLRVLK',
      operatingPnr: 'FAPMKH',
      airline: 'AA',
      flightNumber: '1535',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2027-06-02',
      departureTime: '08:50',
      arrivalTime: '21:00',
    });

    const coalesced = coalesceConnectingEmailEvents(events);
    expect(coalesced).toHaveLength(1);
    expect(coalesced[0]).toMatchObject({
      pnr: 'JLRVLK',
      operatingPnr: 'FAPMKH',
      origin: 'DCA',
      destination: 'LHR',
      price: 22500,
      currency: 'Atmos miles',
      isPoints: 1,
      taxesAmount: 25.6,
    });
  });
});