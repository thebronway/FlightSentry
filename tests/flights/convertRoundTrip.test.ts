import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, RouteItinerary, Settings } from '@/types';

const mocks = vi.hoisted(() => ({ getById: vi.fn(), update: vi.fn(), insert: vi.fn() }));
vi.mock('@/db', () => ({ default: { transaction: (fn: () => void) => fn } }));
vi.mock('@/db/flights', () => ({ flightDb: { getById: mocks.getById, update: mocks.update, updateNextCheckAt: vi.fn() } }));
vi.mock('@/db/history', () => ({ historyDb: { insert: mocks.insert, getByFlightId: vi.fn(() => []) } }));
vi.mock('@/db/settings', () => ({
  settingsDb: { get: () => ({ currency: 'USD', timezone: 'UTC', scheduleFarOut: 48, scheduleStandard: 24, scheduleFinalStretch: 12, checkStartTime: '06:00' }) as Settings },
}));
import { convertFlight } from '@/services/flights';

const pair = (returnFlightNumber: string, time: string, price: number, extra: Partial<RouteItinerary> = {}): RouteItinerary => ({
  airline: 'BA', flightNumber: '8471', origin: 'LCY', destination: 'FLR', price,
  departureTime: '2027-02-27 07:05', arrivalTime: '2027-02-27 10:10',
  returnAirline: 'BA', returnFlightNumber, returnOrigin: 'FLR', returnDestination: 'LCY',
  returnDepartureTime: `2027-03-02 ${time}`, returnArrivalTime: '2027-03-03 00:10', ...extra,
});
const route = {
  id: 32, searchMode: 'Route', tripType: 'round_trip', origin: 'LON', destination: 'FLR', airline: '',
  departureDate: '2027-02-27', returnDate: '2027-03-02', status: 'Watching', isPaused: 0, isManual: 0,
  currentPrice: 216, baselinePrice: 216, currency: 'USD', passengers: 1,
  latestMetadata: JSON.stringify([pair('8046', '18:00', 230), pair('3280', '15:20', 253), pair('521', '12:20', 254, { returnDestination: 'LHR' })]),
} as unknown as Flight;
const legs = [
  { airline: 'KL', flightNumber: '1654', origin: 'FLR', destination: 'AMS' },
  { airline: 'KL', flightNumber: '1001', origin: 'AMS', destination: 'LHR' },
];
const watch = { targetMode: 'flight_watch' as const, airline: 'BA', flightNumber: '8471', origin: 'LON', destination: 'FLR' };

describe('round-trip conversion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getById.mockReturnValue(route);
  });

  it('prices and schedules the selected pair rather than the cheapest return', () => {
    convertFlight(32, { ...watch, returnAirline: 'BA', returnFlightNumber: '3280' });
    expect(mocks.update).toHaveBeenCalledWith(32, expect.objectContaining({
      origin: 'LON', currentPrice: 253, returnAirline: 'BA', returnFlightNumber: '3280', returnLegs: null,
      returnDepartureTime: '15:20', returnArrivalTime: '00:10', returnArrivalDayOffset: 1,
    }));
  });

  it('rejects a route watch conversion without a return flight', () => {
    for (const input of [watch, { ...watch, returnAirline: 'BA' }, { ...watch, targetMode: 'booked' as const, purchasePrice: 200 }]) {
      expect(() => convertFlight(32, input)).toThrow(/Return carrier and flight number/);
    }
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('stores connecting return legs and records both directions in the booking milestone', () => {
    convertFlight(32, { ...watch, targetMode: 'booked', purchasePrice: 240, returnLegs: legs });
    const saved = mocks.update.mock.calls[0][1];
    expect(saved).toMatchObject({ returnAirline: 'KL', returnFlightNumber: '1654' });
    expect(JSON.parse(saved.returnLegs)).toHaveLength(2);
    const milestone = JSON.parse(mocks.insert.mock.calls[0][3].metadata);
    expect(milestone).toMatchObject({ returnAirline: 'KL', returnFlightNumber: '1654' });
    expect(milestone.returnLegs).toHaveLength(2);
  });

  it('drops saved return legs and times for a new nonstop return but keeps them when none is sent', () => {
    mocks.getById.mockReturnValue({
      ...route, searchMode: 'FlightNumber', airline: 'BA', flightNumber: '8471', latestMetadata: null,
      returnAirline: 'KL', returnFlightNumber: '1654', returnLegs: JSON.stringify(legs), returnDepartureTime: '13:05',
    });
    convertFlight(32, { ...watch, returnAirline: 'BA', returnFlightNumber: '99', returnLegs: null });
    expect(mocks.update.mock.calls[0][1]).toMatchObject({ returnFlightNumber: '99', returnLegs: null, returnDepartureTime: null });
    convertFlight(32, watch);
    expect(mocks.update.mock.calls[1][1]).toMatchObject({ returnFlightNumber: '1654', returnLegs: JSON.stringify(legs), returnDepartureTime: '13:05' });
  });

  it('resolves city codes without alternatives and saves a return to another airport in the area', () => {
    const single = { ...watch, returnAirline: 'BA', monitorRouteAlternatives: 0 };
    convertFlight(32, { ...single, returnFlightNumber: '8046' });
    expect(mocks.update.mock.calls[0][1]).toMatchObject({ origin: 'LCY', destination: 'FLR', monitorRouteAlternatives: 0 });
    expect(mocks.update.mock.calls[0][1]).toMatchObject({ returnOrigin: null, returnDestination: null });
    convertFlight(32, { ...single, returnFlightNumber: '521' });
    expect(mocks.update.mock.calls[1][1]).toMatchObject({ origin: 'LCY', returnOrigin: null, returnDestination: 'LHR' });
  });

  it('keeps a city code search when it already covers the return, and refuses a return outside the area', () => {
    convertFlight(32, { ...watch, returnAirline: 'BA', returnFlightNumber: '521' });
    expect(mocks.update.mock.calls[0][1]).toMatchObject({ origin: 'LON', returnDestination: null });
    const toManchester = [legs[0], { ...legs[1], destination: 'MAN' }];
    expect(() =>
      convertFlight(32, { ...watch, origin: 'LCY', returnLegs: toManchester, monitorRouteAlternatives: 0 })
    ).toThrow(/Return To \(MAN\) must be in the same area as LCY/);
    // Typed airports are refused rather than dropped, even when alternatives are watched
    expect(() =>
      convertFlight(32, { ...watch, returnAirline: 'BA', returnFlightNumber: '521', returnDestination: 'MAN' })
    ).toThrow(/Return To \(MAN\) must be in the same area as LON/);
  });
});
