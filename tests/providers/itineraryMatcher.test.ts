import { describe, it, expect } from 'vitest';
import type { Flight, RouteItinerary } from '@/types';
import { matchAndFilterItineraries } from '@/services/providers/itineraryMatcher';

const baseRouteFlight = {
  id: 10,
  searchMode: 'Route',
  origin: 'DCA',
  destination: 'LAX',
  departureDate: '2026-12-20',
  airline: 'ALL',
  flightNumber: null,
  legs: null,
  includedAirlines: null,
  excludedAirlines: null,
  fareTier: 'Standard',
  cabinClass: 'economy',
  baselinePrice: 300,
  currentPrice: 300,
  disableNotifications: 0,
  nextCheckAt: null,
  status: 'Watching',
  isPaused: 0,
  noRedeye: 0,
  priceTrackingDirection: 'drop',
  monitorRouteAlternatives: 0,
  isManual: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} as Flight;

const sampleItineraries: RouteItinerary[] = [
  {
    airline: 'NK',
    flightNumber: '901',
    origin: 'DCA',
    destination: 'LAX',
    price: 180,
    departureTime: '2026-12-20 22:30',
    arrivalTime: '2026-12-21 04:10',
    durationMinutes: 340,
    stops: 1,
    isNonstop: false,
    layoverAirports: ['ORD'],
    maxLayoverMinutes: 180,
  },
  {
    airline: 'DL',
    flightNumber: '452',
    origin: 'DCA',
    destination: 'LAX',
    price: 295,
    departureTime: '2026-12-20 08:15',
    arrivalTime: '2026-12-20 11:05',
    durationMinutes: 350,
    stops: 0,
    isNonstop: true,
  },
  {
    airline: 'UA',
    flightNumber: '120',
    origin: 'DCA',
    destination: 'LAX',
    price: 260,
    departureTime: '2026-12-20 09:00',
    arrivalTime: '2026-12-20 15:30',
    durationMinutes: 570,
    stops: 1,
    isNonstop: false,
    layoverAirports: ['DEN'],
    maxLayoverMinutes: 110,
    legs: [
      {
        airline: 'UA',
        flightNumber: '120',
        origin: 'DCA',
        destination: 'DEN',
        departureTime: '2026-12-20 09:00',
        arrivalTime: '2026-12-20 11:00',
        durationMinutes: 240,
      },
      {
        airline: 'UA',
        flightNumber: '440',
        origin: 'DEN',
        destination: 'LAX',
        departureTime: '2026-12-20 12:50',
        arrivalTime: '2026-12-20 15:30',
        durationMinutes: 160,
      },
    ],
  },
];

describe('matchAndFilterItineraries', () => {
  it('filters route itineraries by excluded airlines, redeye, and maxStops while preserving stop metadata', () => {
    const flight: Flight = {
      ...baseRouteFlight,
      excludedAirlines: 'NK',
      noRedeye: 1,
      maxStops: 0,
    };

    const result = matchAndFilterItineraries(flight, sampleItineraries, {
      providerLabel: 'TestProvider',
    });

    expect(result.status).toBe('Success');
    expect(result.price).toBe(295);
    expect(result.leadingAirline).toBe('DL');
    expect(result.leadingFlightNumber).toBe('452');
    // When maxStops === 0, eligible metadata retains connecting flights for stop-comparison view
    expect(result.itineraries?.some((it) => it.airline === 'UA')).toBe(true);
    // Excluded carriers must never leak into stored metadata
    expect(result.itineraries?.some((it) => it.airline === 'NK')).toBe(false);
  });

  it('excludes excludedAirlines from stored metadata even for daytime itineraries', () => {
    const daytimeExcluded: RouteItinerary[] = [
      ...sampleItineraries,
      {
        airline: 'F9',
        flightNumber: '500',
        origin: 'DCA',
        destination: 'LAX',
        price: 150,
        departureTime: '2026-12-20 10:00',
        arrivalTime: '2026-12-20 13:00',
        durationMinutes: 360,
        stops: 0,
        isNonstop: true,
      },
    ];

    const flight: Flight = {
      ...baseRouteFlight,
      excludedAirlines: 'F9',
      maxStops: 0,
    };

    const result = matchAndFilterItineraries(flight, daytimeExcluded, {
      providerLabel: 'TestProvider',
    });

    expect(result.status).toBe('Success');
    expect(result.price).toBe(295);
    expect(result.itineraries?.some((it) => it.airline === 'F9')).toBe(false);
  });

  it('expands alliance keys in includedAirlines', () => {
    const flight: Flight = {
      ...baseRouteFlight,
      includedAirlines: 'STAR_ALLIANCE',
    };

    const result = matchAndFilterItineraries(flight, sampleItineraries, {
      providerLabel: 'TestProvider',
    });

    expect(result.status).toBe('Success');
    expect(result.leadingAirline).toBe('UA');
    expect(result.price).toBe(260);
  });

  it('matches exact multi-leg connecting itineraries in FlightNumber mode', () => {
    const multiLegFlight: Flight = {
      ...baseRouteFlight,
      searchMode: 'FlightNumber',
      airline: 'UA',
      flightNumber: '120',
      legs: JSON.stringify([
        { airline: 'UA', flightNumber: '120', origin: 'DCA', destination: 'DEN' },
        { airline: 'UA', flightNumber: '440', origin: 'DEN', destination: 'LAX' },
      ]),
    };

    const result = matchAndFilterItineraries(multiLegFlight, sampleItineraries, {
      providerLabel: 'TestProvider',
    });

    expect(result.status).toBe('Success');
    expect(result.price).toBe(260);
    expect(result.matchedDepartureTime).toBe('09:00');
    expect(result.matchedArrivalTime).toBe('15:30');
    expect(result.matchedArrivalDayOffset).toBe(0);
  });

  it('matches partner codeshare flight numbers in single-leg and multi-leg FlightNumber watches', () => {
    const codeshareItineraries: RouteItinerary[] = [
      {
        airline: 'BA',
        flightNumber: '178',
        origin: 'JFK',
        destination: 'LHR',
        price: 540,
        departureTime: '2026-12-20 08:00',
        arrivalTime: '2026-12-20 20:05',
        stops: 0,
        isNonstop: true,
        provider: 'kayak',
        bookingProvider: 'British Airways',
        bookingProviderTier: 'airlines',
        codeshares: ['AA6190', 'IB4652'],
      },
      {
        airline: 'BA',
        flightNumber: '178',
        origin: 'JFK',
        destination: 'MAD',
        price: 610,
        departureTime: '2026-12-20 08:00',
        arrivalTime: '2026-12-21 00:30',
        stops: 1,
        isNonstop: false,
        codeshares: ['AA6190'],
        legs: [
          {
            airline: 'BA',
            flightNumber: '178',
            origin: 'JFK',
            destination: 'LHR',
            departureTime: '2026-12-20 08:00',
            arrivalTime: '2026-12-20 20:05',
            durationMinutes: 425,
          },
          {
            airline: 'IB',
            flightNumber: '3165',
            origin: 'LHR',
            destination: 'MAD',
            departureTime: '2026-12-20 21:30',
            arrivalTime: '2026-12-21 00:30',
            durationMinutes: 120,
          },
        ],
      },
    ];

    const singleWatch: Flight = {
      ...baseRouteFlight,
      searchMode: 'FlightNumber',
      origin: 'JFK',
      destination: 'LHR',
      airline: 'AA',
      flightNumber: '6190',
    };

    const singleMatch = matchAndFilterItineraries(singleWatch, codeshareItineraries, {
      providerLabel: 'OpenFareScraper',
    });
    expect(singleMatch.status).toBe('Success');
    expect(singleMatch.price).toBe(540);
    expect(singleMatch.leadingAirline).toBe('AA');
    expect(singleMatch.leadingFlightNumber).toBe('6190');

    const multiLegWatch: Flight = {
      ...baseRouteFlight,
      searchMode: 'FlightNumber',
      origin: 'JFK',
      destination: 'MAD',
      airline: 'AA',
      flightNumber: '6190',
      legs: JSON.stringify([
        { airline: 'AA', flightNumber: '6190', origin: 'JFK', destination: 'LHR' },
        { airline: 'IB', flightNumber: '3165', origin: 'LHR', destination: 'MAD' },
      ]),
    };

    const multiMatch = matchAndFilterItineraries(multiLegWatch, codeshareItineraries, {
      providerLabel: 'OpenFareScraper',
    });
    expect(multiMatch.status).toBe('Success');
    expect(multiMatch.price).toBe(610);

    // Multi-segment slash-delimited codeshares match both legs cleanly
    const slashCodeshareItinerary: RouteItinerary[] = [
      {
        airline: 'IB',
        flightNumber: '4652',
        origin: 'CDG',
        destination: 'LAS',
        price: 574,
        departureTime: '2027-03-05 10:45',
        arrivalTime: '2027-03-05 18:24',
        stops: 1,
        isNonstop: false,
        codeshares: ['AA49/AA3080'],
        legs: [
          {
            airline: 'IB',
            flightNumber: '4652',
            origin: 'CDG',
            destination: 'DFW',
            departureTime: '2027-03-05 10:45',
            arrivalTime: '2027-03-05 14:30',
            durationMinutes: 645,
          },
          {
            airline: 'IB',
            flightNumber: '7412',
            origin: 'DFW',
            destination: 'LAS',
            departureTime: '2027-03-05 17:15',
            arrivalTime: '2027-03-05 18:24',
            durationMinutes: 189,
          },
        ],
      },
    ];

    const aaMultiLegWatch: Flight = {
      ...baseRouteFlight,
      searchMode: 'FlightNumber',
      origin: 'CDG',
      destination: 'LAS',
      airline: 'AA',
      flightNumber: '49',
      legs: JSON.stringify([
        { airline: 'AA', flightNumber: '49', origin: 'CDG', destination: 'DFW' },
        { airline: 'AA', flightNumber: '3080', origin: 'DFW', destination: 'LAS' },
      ]),
    };

    const slashMatch = matchAndFilterItineraries(aaMultiLegWatch, slashCodeshareItinerary, {
      providerLabel: 'OpenFareScraper',
    });
    expect(slashMatch.status).toBe('Success');
    expect(slashMatch.price).toBe(574);
  });

  it('matches exact paired round-trip itineraries including return codeshares and schedule times', () => {
    const rtItineraries: RouteItinerary[] = [
      {
        airline: 'BA',
        flightNumber: '178',
        origin: 'JFK',
        destination: 'LHR',
        price: 715,
        departureTime: '2026-12-20 08:00',
        arrivalTime: '2026-12-20 20:05',
        stops: 0,
        isNonstop: true,
        returnAirline: 'BA',
        returnFlightNumber: '177',
        returnOrigin: 'LHR',
        returnDestination: 'JFK',
        returnDepartureTime: '2026-12-28 13:15',
        returnArrivalTime: '2026-12-28 16:20',
        returnStops: 0,
        returnIsNonstop: true,
        returnCodeshares: ['AA6191'],
      },
    ];

    const rtWatch: Flight = {
      ...baseRouteFlight,
      searchMode: 'FlightNumber',
      tripType: 'round_trip',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: '2026-12-20',
      returnDate: '2026-12-28',
      airline: 'BA',
      flightNumber: '178',
      returnAirline: 'AA',
      returnFlightNumber: '6191',
    };

    const matched = matchAndFilterItineraries(rtWatch, rtItineraries, {
      providerLabel: 'OpenFareScraper',
    });

    expect(matched.status).toBe('Success');
    expect(matched.price).toBe(715);
    expect(matched.matchedDepartureTime).toBe('08:00');
    expect(matched.matchedArrivalTime).toBe('20:05');
    expect(matched.matchedReturnDepartureTime).toBe('13:15');
    expect(matched.matchedReturnArrivalTime).toBe('16:20');
  });

  it('returns SoldOut when tracked flight number is absent', () => {
    const missingFlight: Flight = {
      ...baseRouteFlight,
      searchMode: 'FlightNumber',
      airline: 'AA',
      flightNumber: '9999',
    };

    const result = matchAndFilterItineraries(missingFlight, sampleItineraries, {
      providerLabel: 'TestProvider',
    });

    expect(result.status).toBe('SoldOut');
    expect(result.price).toBeNull();
  });
});