import { describe, it, expect } from 'vitest';
import { DEFAULT_FORM_STATE, FlightFormState } from '@/components/flightModal/formDefaults';
import { buildFlightPayload, hasPriceRelevantFlightChanges } from '@/components/flightModal/flightFormValidation';

function makeForm(overrides: Partial<FlightFormState> = {}): FlightFormState {
  return {
    ...DEFAULT_FORM_STATE,
    trackingType: 'route_watch',
    origin: 'DCA',
    destination: 'LAX',
    departureDate: '2026-12-20',
    ...overrides,
  };
}

describe('hasPriceRelevantFlightChanges', () => {
  it('returns false when only non-price metadata, alerts, or cadences change', () => {
    const initial = makeForm({
      trackingType: 'flight_booked',
      airline: 'DL',
      flightNumber: '452',
      pnr: 'ABC123',
      notes: 'Initial note',
      minDropDollar: '20',
      disableNotifications: false,
      overrideFarOut: '48',
    });

    const updated = makeForm({
      ...initial,
      pnr: 'XYZ789',
      operatingPnr: 'AA4P2Q',
      notes: 'Updated seat assignment',
      bookingAirline: 'AF',
      departureTime: '09:00',
      arrivalTime: '12:15',
      minDropDollar: '35',
      disableNotifications: true,
      overrideFarOut: '24',
    });

    expect(hasPriceRelevantFlightChanges(initial, updated)).toBe(false);
  });

  it('returns true when route, date, flight identity, legs, cabin, fareTier, or currency changes', () => {
    const base = makeForm({
      trackingType: 'flight_watch',
      airline: 'DL',
      flightNumber: '452',
      cabinClass: 'economy',
      fareTier: 'Standard',
      currency: 'USD',
    });

    expect(hasPriceRelevantFlightChanges(base, { ...base, tripType: 'round_trip', returnDate: '2026-12-28' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, destination: 'SFO' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, departureDate: '2026-12-21' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, departureFlexDays: 2 })).toBe(true);
    expect(
      hasPriceRelevantFlightChanges(
        { ...base, departureFlexDays: 2, departureFlexDirection: 'both' },
        { ...base, departureFlexDays: 2, departureFlexDirection: 'after' }
      )
    ).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, returnAirline: 'UA', returnFlightNumber: '453' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, flightNumber: '453' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, cabinClass: 'business' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, fareTier: 'Basic Economy' })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, passengers: 2 })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, carryOnBags: 1 })).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, checkedBags: 1 })).toBe(true);
    expect(
      hasPriceRelevantFlightChanges(base, { ...base, estimateStandardWithBag: false })
    ).toBe(true);
    expect(hasPriceRelevantFlightChanges(base, { ...base, currency: 'EUR' })).toBe(true);
    expect(
      hasPriceRelevantFlightChanges(base, {
        ...base,
        legs: [
          { airline: 'DL', flightNumber: '523', origin: 'DCA', destination: 'ATL' },
          { airline: 'DL', flightNumber: '890', origin: 'ATL', destination: 'LAX' },
        ],
      })
    ).toBe(true);
  });

  it('returns true when route filter / alternative monitoring changes on route-aware flights', () => {
    const routeInitial = makeForm({
      trackingType: 'route_watch',
      maxStops: null,
      noRedeye: false,
      excludedAirlines: 'NK',
    });
    expect(hasPriceRelevantFlightChanges(routeInitial, { ...routeInitial, maxStops: 0 })).toBe(true);
    expect(hasPriceRelevantFlightChanges(routeInitial, { ...routeInitial, noRedeye: true })).toBe(true);
    expect(hasPriceRelevantFlightChanges(routeInitial, { ...routeInitial, excludedAirlines: 'NK, F9' })).toBe(true);

    const flightWithoutAlt = makeForm({
      trackingType: 'flight_watch',
      airline: 'DL',
      flightNumber: '452',
      monitorRouteAlternatives: false,
      maxStops: null,
    });
    // Changing maxStops while route alternatives are off does not affect single-flight match
    expect(hasPriceRelevantFlightChanges(flightWithoutAlt, { ...flightWithoutAlt, maxStops: 0 })).toBe(false);
    // Enabling monitorRouteAlternatives is price/search-relevant
    expect(
      hasPriceRelevantFlightChanges(flightWithoutAlt, { ...flightWithoutAlt, monitorRouteAlternatives: true })
    ).toBe(true);
  });

  it('serializes operatingPnr and per-leg pnr in buildFlightPayload', () => {
    const form = makeForm({
      trackingType: 'flight_booked',
      airline: 'AA',
      flightNumber: '452',
      origin: 'DCA',
      destination: 'LHR',
      pnr: 'as7k9m',
      operatingPnr: 'aa4p2q',
      purchasePrice: '680',
      legs: [
        { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA4P2Q' },
        { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
      ],
    });

    const { payload } = buildFlightPayload({
      formData: form,
      draftAirline: '',
      draftBookingAirline: '',
      defaultSettings: null,
      isPointsFlight: false,
      detectedRoute: null,
    });

    expect(payload.pnr).toBe('AS7K9M');
    expect(payload.operatingPnr).toBe('AA4P2Q');
    expect(JSON.parse(payload.legs!)).toEqual([
      { airline: 'AA', bookingAirline: null, flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA4P2Q' },
      { airline: 'BA', bookingAirline: null, flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
    ]);
  });
});