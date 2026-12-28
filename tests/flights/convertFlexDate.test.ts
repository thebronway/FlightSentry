import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Flight, RouteItinerary, Settings } from '@/types';

const mocks = vi.hoisted(() => ({ getById: vi.fn(), update: vi.fn(), insert: vi.fn() }));
vi.mock('@/db', () => ({ default: { transaction: (fn: () => void) => fn } }));
vi.mock('@/db/flights', () => ({ flightDb: { getById: mocks.getById, update: mocks.update, updateNextCheckAt: vi.fn() } }));
vi.mock('@/db/history', () => ({ historyDb: { insert: mocks.insert, getByFlightId: vi.fn(() => []) } }));
vi.mock('@/db/settings', () => ({
  settingsDb: { get: () => ({ currency: 'USD', timezone: 'UTC', scheduleFarOut: 48, scheduleStandard: 24, scheduleFinalStretch: 12, checkStartTime: '06:00' }) as Settings },
}));
vi.mock('@/utils/date', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/date')>()),
  getTodayDateString: () => '2027-03-04',
}));
import { convertFlight } from '@/services/flights';
import { publicFlightConvertSchema } from '@/utils/validation';

const option = (date: string, price: number, time: string): RouteItinerary => ({
  airline: 'DL', flightNumber: '1', origin: 'JFK', destination: 'LHR', price,
  departureDate: date, departureTime: `${date} ${time}`, arrivalTime: `${date} 23:00`,
});
const flexWatch = {
  id: 7, searchMode: 'Route', tripType: 'one_way', origin: 'JFK', destination: 'LHR', airline: '',
  departureDate: '2027-03-05', departureFlexDays: 2, departureFlexDirection: 'both', status: 'Watching',
  isPaused: 0, isManual: 0, currentPrice: 300, baselinePrice: 300, currency: 'USD', passengers: 1,
  latestMetadata: JSON.stringify([option('2027-03-05', 400, '08:00'), option('2027-03-06', 300, '09:30')]),
} as unknown as Flight;
const watch = { targetMode: 'flight_watch' as const, airline: 'DL', flightNumber: '1' };

describe('converting a flexible-date watch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getById.mockReturnValue(flexWatch);
  });

  it('saves the date, fare and time of the picked flight', () => {
    convertFlight(7, { ...watch, departureDate: '2027-03-06' });
    expect(mocks.update).toHaveBeenCalledWith(7, expect.objectContaining({
      departureDate: '2027-03-06', departureFlexDays: 0, currentPrice: 300, departureTime: '09:30', arrivalDayOffset: 0,
    }));
  });

  it('books the picked date', () => {
    convertFlight(7, { targetMode: 'booked', airline: 'DL', flightNumber: '1', purchasePrice: 310, departureDate: '2027-03-06' });
    expect(mocks.update).toHaveBeenCalledWith(7, expect.objectContaining({ status: 'Booked', departureDate: '2027-03-06' }));
  });

  it('keeps the saved date, with its own fare, when none is sent', () => {
    convertFlight(7, watch);
    expect(mocks.update).toHaveBeenCalledWith(7, expect.objectContaining({ departureDate: '2027-03-05', currentPrice: 400 }));
  });

  it('refuses dates outside the window, in the past, or on a fixed-date watch', () => {
    expect(() => convertFlight(7, { ...watch, departureDate: '2027-03-09' })).toThrow(/2027-03-09/);
    expect(() => convertFlight(7, { ...watch, departureDate: '2027-03-03' })).toThrow(/2027-03-03/);
    mocks.getById.mockReturnValue({ ...flexWatch, departureFlexDays: 0 });
    expect(() => convertFlight(7, { ...watch, departureDate: '2027-03-06' })).toThrow(/2027-03-06/);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('validates the date format and keeps it optional', () => {
    expect(publicFlightConvertSchema.safeParse(watch).success).toBe(true);
    expect(publicFlightConvertSchema.safeParse({ ...watch, departureDate: '03/06/2027' }).success).toBe(false);
  });
});
