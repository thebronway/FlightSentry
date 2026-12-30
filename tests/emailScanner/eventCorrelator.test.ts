import { describe, it, expect } from 'vitest';
import type { Flight, ParsedFlightEmailEvent } from '@/types';
import { correlateEventWithTrackedFlights, pairRoundTripEmailEvents } from '@/services/emailScanner/eventCorrelator';

const makeFlight = (overrides: Partial<Flight>): Flight =>
  ({
    id: 1,
    searchMode: 'FlightNumber',
    origin: 'DCA',
    destination: 'LAX',
    departureDate: '2026-12-20',
    departureTime: '08:15',
    arrivalTime: '11:05',
    airline: 'DL',
    flightNumber: '452',
    pnr: 'K9XZ4B',
    fareTier: 'Standard',
    cabinClass: 'economy',
    baselinePrice: 350,
    purchasePrice: 350,
    currentPrice: 350,
    disableNotifications: 0,
    nextCheckAt: null,
    status: 'Booked',
    isPaused: 0,
    noRedeye: 0,
    priceTrackingDirection: 'drop',
    monitorRouteAlternatives: 0,
    isManual: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  } as Flight);

describe('correlateEventWithTrackedFlights', () => {
  it('reclassifies a new_booking matching an existing Booked flight as a rebook', () => {
    const bookedFlight = makeFlight({ id: 7, status: 'Booked', purchasePrice: 350 });
    const event: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'NEW99X',
      airline: 'DL',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      price: 280,
      currency: 'USD',
      confidence: 'high',
      parserSource: 'schema_org',
    };

    const result = correlateEventWithTrackedFlights(event, [bookedFlight]);
    expect(result).not.toBeNull();
    expect(result?.event.eventType).toBe('rebook');
    expect(result?.matchedFlightId).toBe(7);
  });

  it('matches a new_booking to a Watched route using metro co-location (WAS -> DCA)', () => {
    const watchedRoute = makeFlight({
      id: 12,
      searchMode: 'Route',
      status: 'Watching',
      origin: 'WAS',
      destination: 'LAX',
      airline: 'ALL',
      flightNumber: null,
      pnr: null,
      purchasePrice: null,
    });

    const event: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'AB12CD',
      airline: 'UA',
      flightNumber: '900',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      confidence: 'high',
      parserSource: 'heuristic',
    };

    const result = correlateEventWithTrackedFlights(event, [watchedRoute]);
    expect(result?.event.eventType).toBe('new_booking');
    expect(result?.matchedFlightId).toBe(12);
  });

  it('drops schedule_change events with no material change and keeps material time changes', () => {
    const bookedFlight = makeFlight({
      id: 5,
      departureTime: '08:15',
      arrivalTime: '11:05',
    });

    const noChange: ParsedFlightEmailEvent = {
      eventType: 'schedule_change',
      pnr: 'K9XZ4B',
      airline: 'DL',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      departureTime: '08:15',
      arrivalTime: '11:05',
      confidence: 'high',
      parserSource: 'schema_org',
    };
    expect(correlateEventWithTrackedFlights(noChange, [bookedFlight])).toBeNull();

    const materialChange: ParsedFlightEmailEvent = {
      ...noChange,
      departureTime: '09:30',
    };
    const matched = correlateEventWithTrackedFlights(materialChange, [bookedFlight]);
    expect(matched?.matchedFlightId).toBe(5);
  });

  it('pairs outbound and return segments sharing a PNR into a single round-trip event', () => {
    const outbound: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'RT1234',
      airline: 'BA',
      flightNumber: '178',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      departureTime: '08:00',
      arrivalTime: '20:05',
      price: 715,
      currency: 'USD',
      confidence: 'high',
      parserSource: 'schema_org',
    };
    const inbound: ParsedFlightEmailEvent = {
      eventType: 'new_booking',
      pnr: 'RT1234',
      airline: 'BA',
      flightNumber: '177',
      origin: 'LHR',
      destination: 'JFK',
      departureDate: '2026-12-28',
      departureTime: '13:15',
      arrivalTime: '16:20',
      price: null,
      currency: null,
      confidence: 'high',
      parserSource: 'schema_org',
    };

    const paired = pairRoundTripEmailEvents([outbound, inbound]);
    expect(paired).toHaveLength(1);
    expect(paired[0]).toMatchObject({
      tripType: 'round_trip',
      pnr: 'RT1234',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      returnDate: '2026-12-28',
      airline: 'BA',
      flightNumber: '178',
      returnAirline: 'BA',
      returnFlightNumber: '177',
      returnDepartureTime: '13:15',
      returnArrivalTime: '16:20',
      price: 715,
    });
  });

  describe('returns from or to a different airport', () => {
    const leg = (origin: string, destination: string, departureDate: string, flightNumber: string): ParsedFlightEmailEvent => ({
      eventType: 'new_booking', pnr: 'RT5678', airline: 'BA', flightNumber, origin, destination, departureDate,
      confidence: 'high', parserSource: 'schema_org',
    });

    it('pairs both directions when their airports are in the same area', () => {
      const paired = pairRoundTripEmailEvents([leg('LHR', 'FLR', '2027-02-27', '1'), leg('FLR', 'LCY', '2027-03-02', '2')]);
      expect(paired).toHaveLength(1);
      expect(paired[0]).toMatchObject({
        tripType: 'round_trip', origin: 'LHR', destination: 'FLR', returnOrigin: null, returnDestination: 'LCY',
      });
    });

    it('prefers an exact reverse and leaves airports in other areas unpaired', () => {
      const paired = pairRoundTripEmailEvents([
        leg('LHR', 'FLR', '2027-02-27', '1'), leg('FLR', 'LCY', '2027-03-01', '2'), leg('FLR', 'LHR', '2027-03-02', '3'),
      ]);
      expect(paired[0]).toMatchObject({ returnFlightNumber: '3', returnDestination: null });
      expect(pairRoundTripEmailEvents([leg('LHR', 'FLR', '2027-02-27', '1'), leg('FLR', 'MAN', '2027-03-02', '2')])).toHaveLength(2);
    });

    it('reports a schedule change that only moves the return airport', () => {
      const flight = makeFlight({ id: 5, pnr: 'RT5678', tripType: 'round_trip', origin: 'LHR', destination: 'FLR', airline: 'BA', flightNumber: '1', departureDate: '2027-02-27', returnDate: '2027-03-02' });
      const event: ParsedFlightEmailEvent = {
        ...leg('LHR', 'FLR', '2027-02-27', '1'), eventType: 'schedule_change', tripType: 'round_trip', returnDate: '2027-03-02',
      };
      expect(correlateEventWithTrackedFlights(event, [flight])).toBeNull();
      expect(correlateEventWithTrackedFlights({ ...event, returnDestination: 'LCY' }, [flight])?.matchedFlightId).toBe(5);
    });
  });

  it('correlates partner-carrier schedule changes using operatingPnr or per-leg pnr', () => {
    const bookedPartner = makeFlight({
      id: 19,
      pnr: 'AS7K9M',
      operatingPnr: 'AA4P2Q',
      origin: 'DCA',
      destination: 'LHR',
      legs: JSON.stringify([
        { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA4P2Q' },
        { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
      ]),
      departureTime: '15:30',
      arrivalTime: '07:55',
    });

    const partnerNotice: ParsedFlightEmailEvent = {
      eventType: 'schedule_change',
      pnr: 'BA8888',
      airline: 'BA',
      flightNumber: '178',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      departureTime: '20:15',
      arrivalTime: '08:25',
      confidence: 'high',
      parserSource: 'heuristic',
    };

    const matched = correlateEventWithTrackedFlights(partnerNotice, [bookedPartner]);
    expect(matched?.matchedFlightId).toBe(19);
  });
});