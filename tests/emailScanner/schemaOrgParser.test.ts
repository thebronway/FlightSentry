import { describe, it, expect } from 'vitest';
import { extractSchemaOrgFlightEvents } from '@/services/emailScanner/schemaOrgParser';

describe('extractSchemaOrgFlightEvents', () => {
  it('extracts JSON-LD FlightReservation and enriches price/points from HTML payment block', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "http://schema.org",
              "@type": "FlightReservation",
              "reservationNumber": "K9XZ4B",
              "reservationStatus": "http://schema.org/ReservationConfirmed",
              "reservationFor": {
                "@type": "Flight",
                "flightNumber": "DL 452",
                "airline": { "@type": "Airline", "iataCode": "DL", "name": "Delta Air Lines" },
                "departureAirport": { "@type": "Airport", "iataCode": "DCA" },
                "arrivalAirport": { "@type": "Airport", "iataCode": "LAX" },
                "departureTime": "2026-12-20T08:15:00-05:00",
                "arrivalTime": "2026-12-20T11:05:00-08:00"
              }
            }
          </script>
        </head>
        <body>
          <div>Payment Summary</div>
          <div>Total paid: $5.60 + 28,500 SkyMiles miles</div>
        </body>
      </html>
    `;

    const events = extractSchemaOrgFlightEvents(
      html,
      'Your Delta Flight Receipt',
      '',
      ['Delta SkyMiles'],
      '2026-12-01T12:00:00Z'
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'new_booking',
      parserSource: 'schema_org',
      pnr: 'K9XZ4B',
      airline: 'DL',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      departureTime: '08:15',
      arrivalTime: '11:05',
      price: 28500,
      currency: 'Delta SkyMiles',
      isPoints: 1,
      taxesAmount: 5.6,
      taxesCurrency: 'USD',
    });
  });

  it('extracts HTML Microdata FlightReservation and detects cancellation status', () => {
    const html = `
      <div itemscope itemtype="http://schema.org/FlightReservation">
        <meta itemprop="reservationNumber" content="AB12CD" />
        <meta itemprop="reservationStatus" content="http://schema.org/ReservationCancelled" />
        <div itemprop="reservationFor" itemscope itemtype="http://schema.org/Flight">
          <meta itemprop="flightNumber" content="123" />
          <div itemprop="airline" itemscope itemtype="http://schema.org/Airline">
            <meta itemprop="iataCode" content="B6" />
          </div>
          <div itemprop="departureAirport" itemscope itemtype="http://schema.org/Airport">
            <meta itemprop="iataCode" content="JFK" />
          </div>
          <div itemprop="arrivalAirport" itemscope itemtype="http://schema.org/Airport">
            <meta itemprop="iataCode" content="BOS" />
          </div>
          <meta itemprop="departureTime" content="2026-12-22T14:30:00-05:00" />
        </div>
      </div>
    `;

    const events = extractSchemaOrgFlightEvents(html, 'Flight Cancellation Notice', '');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'cancellation',
      parserSource: 'schema_org_microdata',
      pnr: 'AB12CD',
      airline: 'B6',
      flightNumber: '123',
      origin: 'JFK',
      destination: 'BOS',
      departureDate: '2026-12-22',
    });
  });

  it('rejects invalid IATA airport codes and 8-char or stopword PNRs in JSON-LD', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "http://schema.org",
              "@type": "FlightReservation",
              "reservationNumber": "TOOLONG8",
              "reservationFor": {
                "@type": "Flight",
                "flightNumber": "DL 452",
                "airline": { "@type": "Airline", "iataCode": "DL" },
                "departureAirport": { "@type": "Airport", "iataCode": "ZZZ" },
                "arrivalAirport": { "@type": "Airport", "iataCode": "LAX" },
                "departureTime": "2026-12-20T08:15:00-05:00"
              }
            }
          </script>
        </head>
      </html>
    `;

    const events = extractSchemaOrgFlightEvents(html, 'Flight Receipt', '');
    expect(events).toHaveLength(1);
    expect(events[0].pnr).toBeNull();
    expect(events[0].origin).toBeNull();
    expect(events[0].destination).toBe('LAX');
  });
});