import { describe, it, expect } from 'vitest';
import type { Flight } from '@/types';
import { buildInitialFormState, DEFAULT_FORM_STATE, FlightFormState } from '@/components/flightModal/formDefaults';
import { buildFlightPayload, hasPriceRelevantFlightChanges, validateFlightForm } from '@/components/flightModal/flightFormValidation';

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

  it('auto-derives operatingPnr from multi-leg PNRs, clears stale operatingPnr when leg PNRs are removed, and hydrates legacy operatingPnr onto Leg 1', () => {
    const derivedFromLegs = makeForm({
      trackingType: 'flight_booked',
      airline: 'AA',
      flightNumber: '4551',
      origin: 'DCA',
      destination: 'LHR',
      pnr: 'JLRVLK',
      operatingPnr: '',
      purchasePrice: '680',
      legs: [
        { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK', pnr: 'FAPMKH' },
        { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR', pnr: 'FAPMKH' },
      ],
    });

    const derivedResult = buildFlightPayload({
      formData: derivedFromLegs,
      draftAirline: '',
      draftBookingAirline: '',
      defaultSettings: null,
      isPointsFlight: false,
      detectedRoute: null,
    });
    expect(derivedResult.payload.operatingPnr).toBe('FAPMKH');

    const clearedLegPnrs = makeForm({
      ...derivedFromLegs,
      operatingPnr: 'STALE1',
      legs: [
        { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK', pnr: null },
        { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR', pnr: null },
      ],
    });
    const clearedResult = buildFlightPayload({
      formData: clearedLegPnrs,
      draftAirline: '',
      draftBookingAirline: '',
      defaultSettings: null,
      isPointsFlight: false,
      detectedRoute: null,
    });
    expect(clearedResult.payload.operatingPnr).toBeNull();

    const legacyMultiLegFlight = {
      id: 77,
      searchMode: 'FlightNumber',
      tripType: 'one_way',
      origin: 'DCA',
      destination: 'LHR',
      departureDate: '2027-06-02',
      airline: 'AA',
      flightNumber: '4551',
      legs: JSON.stringify([
        { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK' },
        { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR' },
      ]),
      pnr: 'JLRVLK',
      operatingPnr: 'FAPMKH',
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 22500,
      purchasePrice: 22500,
      currentPrice: 22500,
      currency: 'Atmos miles',
      status: 'Booked',
      wasBooked: 1,
      isPaused: 1,
      isManual: 1,
      disableNotifications: 1,
      noRedeye: 0,
      priceTrackingDirection: 'drop',
      monitorRouteAlternatives: 0,
    } as Flight;

    const hydrated = buildInitialFormState(legacyMultiLegFlight, null, ['Atmos miles']);
    expect(hydrated.legs[0].pnr).toBe('FAPMKH');
  });
});
describe('different return airport', () => {
  const trip = makeForm({
    tripType: 'round_trip', origin: 'LHR', destination: 'FLR',
    departureDate: '2099-02-27', returnDate: '2099-03-02', returnDestination: 'LCY',
  });
  const shared = {
    draftAirline: '', draftBookingAirline: '', defaultSettings: null, isPointsFlight: false, detectedRoute: null,
  };
  const validate = (formData: FlightFormState) =>
    validateFlightForm({ ...shared, formData, dsStatus: { available: true } as any });

  it('loads, checks and sends the return airports', () => {
    expect(buildInitialFormState({ tripType: 'round_trip', returnDate: '2099-03-02', returnDestination: 'LCY' } as Flight, null, [])).toMatchObject({ returnOrigin: '', returnDestination: 'LCY' });
    expect(validate(trip)).toBeNull();
    expect(validate({ ...trip, returnDestination: 'MAN' })).toBe('Return To (MAN) must be in the same area as LHR.');
    expect(buildFlightPayload({ ...shared, formData: trip }).payload).toMatchObject({ returnOrigin: null, returnDestination: 'LCY' });
    expect(buildFlightPayload({ ...shared, formData: { ...trip, tripType: 'one_way' } }).payload).toMatchObject({ returnOrigin: null, returnDestination: null });
    expect(hasPriceRelevantFlightChanges(trip, { ...trip, returnDestination: '' })).toBe(true);
  });
});
