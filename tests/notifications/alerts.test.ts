import { describe, it, expect } from 'vitest';
import type { Flight, InboxEmailItem, RouteItinerary } from '@/types';
import { formatInboxEmailAlert, formatPriceDropAlert, formatPriceIncreaseAlert } from '@/services/notifications';

const APP = 'https://flights.example.com';

const flight = (overrides: Partial<Flight> = {}) =>
  ({
    id: 7,
    searchMode: 'Route',
    tripType: 'one_way',
    origin: 'DCA',
    destination: 'LAX',
    departureDate: '2027-04-10',
    airline: 'DL',
    flightNumber: null,
    fareTier: 'Standard',
    cabinClass: 'premium_economy',
    baselinePrice: 300,
    currentPrice: 300,
    purchasePrice: null,
    passengers: 1,
    ...overrides,
  }) as unknown as Flight;

const itinerary = (overrides: Partial<RouteItinerary>) =>
  ({ airline: 'DL', flightNumber: '452', price: 250, isNonstop: true, stops: 0, ...overrides }) as RouteItinerary;

const details = (overrides = {}) => ({
  airline: 'DL',
  flightNumber: '452',
  sourceUsed: 'openfarescraper',
  scraperEngine: 'google' as const,
  itineraries: [itinerary({}), itinerary({ airline: 'UA', flightNumber: '88', price: 280, isNonstop: false, stops: 1 })],
  ...overrides,
});

describe('price alerts', () => {
  it('shows the price change, trip and source by name', () => {
    const { title, body, htmlBody, tone } = formatPriceDropAlert(flight(), 250, details(), 'USD', APP);
    expect(title).toBe('Price Drop: DCA → LAX is now $250 (DL 452)');
    expect(tone).toBe('positive');
    expect(body).toContain('**Down:** $50');
    expect(body).toContain('**DCA → LAX**\n**Sat, Apr 10, 2027**');
    expect(body).toContain('**Cabin and fare:** Premium Economy · Standard');
    expect(body).toContain('**Found by:** OpenFareScraper (Google)');
    expect(body).toContain('UA 88 · 1 stop · $280');
    expect(body).toContain(`(${APP}/dashboard/flights/7)`);
    expect(htmlBody).toContain(`href="${APP}/dashboard/flights/7"`);
  });

  it('gives group totals and the receipt for a booked flight', () => {
    const { title, body } = formatPriceDropAlert(
      flight({ purchasePrice: 300, passengers: 2, pnr: 'ABC123' }), 250, details(), 'USD', APP
    );
    expect(title).toContain('Rebook and Save');
    expect(body).toContain('per person, $500 for 2 adults');
    expect(body).toContain('**You could save:** $100 in total');
    expect(body).toContain('**Confirmation:** ABC123');
  });

  it('shows the cheapest date of a flexible watch in price increases, in every format', () => {
    const { body, htmlBody } = formatPriceIncreaseAlert(
      flight({ departureFlexDays: 2 } as Partial<Flight>),
      360,
      details({ itineraries: [itinerary({ price: 360, departureDate: '2027-04-12' })] }),
      'USD',
      APP
    );
    expect(body).toContain('**Mon, Apr 12, 2027 (cheapest date)**');
    expect(htmlBody).toContain('Mon, Apr 12, 2027');
    expect(htmlBody).not.toContain('Sat, Apr 10, 2027');
  });

  it('shows both dates of a round trip under the route', () => {
    const { body } = formatPriceDropAlert(
      flight({ tripType: 'round_trip', returnDate: '2027-04-15' }), 250, details(), 'USD', APP
    );
    expect(body).toContain('**DCA ⇄ LAX (round trip)**\n**Sat, Apr 10, 2027 – Thu, Apr 15, 2027**');
    const other = formatPriceDropAlert(
      flight({ tripType: 'round_trip', returnDate: '2027-04-15', returnDestination: 'IAD' }), 250, details(), 'USD', APP
    );
    expect(other.body).toContain('DCA → LAX / LAX → IAD (round trip)');
  });

  it('links to KAYAK only when the alerted fare came from KAYAK', () => {
    const body = (overrides: object) => formatPriceDropAlert(flight(), 250, details(overrides), 'USD', APP).body;
    const kayak = 'https://www.kayak.com/flights/';
    expect(body({})).not.toContain(kayak);
    expect(body({ scraperEngine: 'kayak' })).toContain(kayak);
    const both = (winner: 'google' | 'kayak') => ({
      scraperEngine: 'both',
      itineraries: [itinerary({ provider: winner }), itinerary({ airline: 'UA', price: 280, provider: 'kayak' })],
    });
    expect(body(both('google'))).not.toContain(kayak);
    expect(body(both('kayak'))).toContain(kayak);
  });

  it('leaves out FlightSentry links when no app address is set', () => {
    const { body, htmlBody } = formatPriceDropAlert(flight(), 250, details(), 'USD', null);
    expect(body + htmlBody).not.toContain('localhost');
    expect(body + htmlBody).not.toContain('/dashboard/');
    expect(body).toContain('Settings → Email Scanner');
    expect(body).toContain('[Google Flights](https://');
  });
});

describe('Inbox alerts', () => {
  const item = (id: number, overrides: Partial<InboxEmailItem> = {}) =>
    ({
      id,
      accountLabel: 'Gmail',
      eventType: 'new_booking',
      airline: 'UA',
      flightNumber: '100',
      origin: 'IAD',
      destination: 'SFO',
      departureDate: '2027-04-01',
      ...overrides,
    }) as InboxEmailItem;

  it('shows the date under the route and says what to do in the Inbox', () => {
    const { body } = formatInboxEmailAlert([item(1)], APP);
    expect(body).toContain('**IAD → SFO**\n**Thu, Apr 1, 2027**\n\nGo to your Inbox to add this booking.');
    expect(formatInboxEmailAlert([item(1, { eventType: 'cancellation' })], APP).body).toContain('remove the cancelled flight');
  });

  it('lists ten items at most and counts the rest', () => {
    const { title, body } = formatInboxEmailAlert(Array.from({ length: 13 }, (_, i) => item(i + 1)), APP);
    expect(title).toBe('13 Airline Emails to Review');
    expect(body).toContain('itemId=10)');
    expect(body).not.toContain('itemId=11)');
    expect(body).toContain('3 more are waiting in the Inbox.');
  });

  it('does not let an email subject add a link or HTML', () => {
    const { body, htmlBody } = formatInboxEmailAlert(
      [item(1, { emailSubject: '[Pay now](https://evil.example) <img src=x>' })], APP
    );
    expect(body).not.toContain('[Pay now](');
    expect(htmlBody).not.toContain('<img');
  });
});
