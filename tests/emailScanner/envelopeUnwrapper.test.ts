import { describe, it, expect } from 'vitest';
import { unwrapEmailEnvelope } from '@/services/emailScanner/envelopeUnwrapper';
import { extractIcsFlightEvents } from '@/services/emailScanner/icsParser';

describe('unwrapEmailEnvelope: MIME text/calendar decoding', () => {
  it('extracts Base64-encoded inline text/calendar MIME parts cleanly', async () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      'SUMMARY:Flight DL 452 DCA -> LAX',
      'DESCRIPTION:Confirmation Code: K9XZ4B',
      'DTSTART:20261220T130000Z',
      'DTEND:20261220T183000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const base64Ics = Buffer.from(ics, 'utf8').toString('base64');
    const rawMime = [
      'From: reservations@delta.com',
      'To: traveler@example.com',
      'Subject: Your Delta Flight Itinerary',
      'Date: Sun, 01 Dec 2026 12:00:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: multipart/alternative; boundary="b1"',
      '',
      '--b1',
      'Content-Type: text/plain; charset="utf-8"',
      '',
      'Your flight is confirmed.',
      '--b1',
      'Content-Type: text/calendar; charset="utf-8"; method=REQUEST',
      'Content-Transfer-Encoding: base64',
      '',
      base64Ics,
      '--b1--',
    ].join('\r\n');

    const envelope = await unwrapEmailEnvelope(Buffer.from(rawMime, 'utf8'));
    expect(envelope.icsPayloads).toHaveLength(1);
    expect(envelope.icsPayloads[0]).toContain('BEGIN:VCALENDAR');

    const events = extractIcsFlightEvents(
      envelope.icsPayloads,
      envelope.subject || '',
      envelope.textBody,
      envelope.emailDate
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      airline: 'DL',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'LAX',
      pnr: 'K9XZ4B',
    });
  });

  it('decodes quoted-printable text/calendar parts without soft line-break artifacts', async () => {
    const rawMime = [
      'From: reservations@aa.com',
      'To: traveler@example.com',
      'Subject: Trip Cancelled',
      'Date: Sun, 01 Dec 2026 12:00:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="b2"',
      '',
      '--b2',
      'Content-Type: text/plain; charset="utf-8"',
      '',
      'See attached cancellation.',
      '--b2',
      'Content-Type: text/calendar; charset="utf-8"; method=CANCEL; name="cancel.ics"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'METHOD:CANCEL',
      'BEGIN:VEVENT',
      'SUMMARY:Flight AA 210 =',
      'JFK -> LAX',
      'DESCRIPTION:Record Locator: Z9Y8X7',
      'DTSTART:20261224T160000Z',
      'END:VEVENT',
      'END:VCALENDAR',
      '--b2--',
    ].join('\r\n');

    const envelope = await unwrapEmailEnvelope(Buffer.from(rawMime, 'utf8'));
    expect(envelope.icsPayloads).toHaveLength(1);
    expect(envelope.icsPayloads[0]).not.toContain('=\r\n');
    expect(envelope.icsPayloads[0]).toContain('SUMMARY:Flight AA 210 JFK -> LAX');

    const events = extractIcsFlightEvents(
      envelope.icsPayloads,
      envelope.subject || '',
      envelope.textBody,
      envelope.emailDate
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'cancellation',
      airline: 'AA',
      flightNumber: '210',
      origin: 'JFK',
      destination: 'LAX',
      pnr: 'Z9Y8X7',
    });
  });

  it('falls back to decoded textBody when VCALENDAR is embedded inline in plain text', async () => {
    const rawMime = [
      'From: reservations@united.com',
      'To: traveler@example.com',
      'Subject: United Inline Calendar',
      'Date: Sun, 01 Dec 2026 12:00:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="utf-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'SUMMARY:Flight UA 882 =',
      'DCA - ORD',
      'DESCRIPTION:Confirmation Code: Q7W8E9',
      'DTSTART:20261218T134500Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const envelope = await unwrapEmailEnvelope(Buffer.from(rawMime, 'utf8'));
    expect(envelope.icsPayloads).toHaveLength(1);
    expect(envelope.icsPayloads[0]).toContain('SUMMARY:Flight UA 882 DCA - ORD');
  });
});