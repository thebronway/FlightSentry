import { describe, it, expect } from 'vitest';
import { coalesceConnectingEmailEvents } from '@/services/emailScanner/connectingCoalescer';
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

  it('recovers SMTP line-wrapped JSON-LD strings, enriches partner operatingPnr, and resolves booking-carrier award loyalty currency', () => {
    const wrappedJsonLd =
      '[{"@context":"https://schema.org","@type":"FlightReservation","reservationId":"JLRVLK","reservationStatus":"https://schema.org/ReservationConfirmed","underName":{"@type":"Person","name":"Traveler One"},"reservationFor":{"@type":"Flight","flightNumber":"4551","departureTime":"2027-06-02T06:00:00-07:00","arrivalTime":"2027-06-02T07:30:00-07:00","provider":{"@type":"Airline","name":"American Airlines","iataCode":"AA"},"departureAirport":{"@type":"Airport","name":"DCA","iataCode":"DCA"},"arrivalAirport":{"@type":"Airport","name":"JFK","iataCode":"JFK"}}},' +
      '{"@context":"https://schema.org","@type":"FlightReservation","reservationId":"JLRVLK","reservationStatus":"https://schema.org/ReservationConfirmed","underName":{"@type":"Person","name":"Traveler\r\n One"},"reservationFor":{"@type":"Flight","flightNumber":"1535","departureTime":"2027-06-02T08:50:00-07:00","arrivalTime":"2027-06-02T21:00:00-07:00","provider":{"@type":"Airline","name":"American Airlines","iataCode":"AA"},"departureAirport":{"@type":"Airport","name":"JFK","iataCode":"JFK"},"arrivalAirport":{"@type":"Airport","name":"LHR","iataCode":"LHR"}}}]';

    const html = `
      <html>
        <head>
          <script type="application/ld+json">${wrappedJsonLd}</script>
        </head>
        <body>
          <p>Check in on American Airlines website using your American Airlines confirmation code FAPMKH within 24 hours of your flight.</p>
          <h4>Summary of airfare charges</h4>
          <h3>Fare breakdown</h3>
          <p>Base fare and surcharges $0.00</p>
          <p>Taxes and other fees $5.60</p>
          <p>Partner award fee $20.00</p>
          <p>Total charges for air travel $25.60</p>
          <p>$25.60 to be charged to the VISA card held by Traveler One on Dec 16, 2026.</p>
          <p>22500 points have been redeemed from Atmos Rewards Account #100200300.</p>
        </body>
      </html>
    `;

    const events = extractSchemaOrgFlightEvents(
      html,
      'Your flight is booked: JLRVLK to London on 06/02/2027',
      '',
      ['Atmos miles'],
      '2026-12-16T08:24:46Z',
      'reservation@email.alaskaair.com'
    );

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      parserSource: 'schema_org',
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
      parserSource: 'schema_org',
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
    expect(coalesced[0].legs).toEqual([
      { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK', pnr: 'FAPMKH' },
      { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR', pnr: 'FAPMKH' },
    ]);
  });
});