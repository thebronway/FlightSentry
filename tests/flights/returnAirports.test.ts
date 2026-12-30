import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';

let testDb: InstanceType<typeof Database>;

vi.mock('@/db', () => ({
  default: new Proxy(
    {},
    {
      get(_target, prop: string | symbol) {
        const val = (testDb as any)[prop];
        return typeof val === 'function' ? val.bind(testDb) : val;
      },
    }
  ),
}));

import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { inboxEmailsDb } from '@/db/inboxEmails';
import { exportBackupJson, importBackupJson } from '@/services/backup';
import { applyInboxEmail } from '@/services/emailScanner/inboxApplier';
import { createFlight, rebookFlight, updateFlight } from '@/services/flights';
import { serializePublicFlightSummary } from '@/services/publicApi/flightSerializer';

const watch = {
  searchMode: 'Route' as const, tripType: 'round_trip' as const, origin: 'LHR', destination: 'FLR',
  departureDate: '2099-02-27', returnDate: '2099-03-02', baselinePrice: 300, returnDestination: 'LCY',
  fareTier: 'Standard' as const, cabinClass: 'economy' as const, runInitialCheck: false,
};
const create = async (extra: Record<string, unknown> = {}) => (await createFlight({ ...watch, ...extra } as any)).flight;

const enqueue = (extra: Record<string, unknown> = {}) =>
  inboxEmailsDb.enqueue({
    accountId: null, accountLabel: 'Personal', eventType: 'new_booking', dedupeKey: 'k', pnr: 'RT5678',
    airline: 'BA', flightNumber: '1', origin: 'LHR', destination: 'FLR', tripType: 'round_trip',
    departureDate: '2099-02-27', returnDate: '2099-03-02', returnAirline: 'BA', returnFlightNumber: '2',
    returnDestination: 'LCY', price: 400, currency: 'USD', isPoints: 0, confidence: 'high', parserSource: 'schema_org',
    ...extra,
  } as any);

describe('saving return airports', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_SECRET = 'vitest-backup-encryption-secret-32-chars';
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });
  afterEach(() => testDb.close());

  it('saves them on create and rejects airports outside the area', async () => {
    expect(await create()).toMatchObject({ returnOrigin: null, returnDestination: 'LCY' });
    expect(await create({ returnDestination: 'LHR' })).toMatchObject({ returnDestination: null });
    await expect(create({ returnDestination: 'MAN' })).rejects.toThrow(/same area as LHR/);
  });

  it('takes them from connecting return legs', async () => {
    const flight = await create({
      searchMode: 'FlightNumber', airline: 'KL', flightNumber: '1', returnDestination: null,
      returnLegs: [
        { airline: 'KL', flightNumber: '2', origin: 'FLR', destination: 'AMS' },
        { airline: 'KL', flightNumber: '3', origin: 'AMS', destination: 'LCY' },
      ],
    });
    expect(flight.returnDestination).toBe('LCY');
  });

  it('keeps, clears and drops them on update', async () => {
    const { id } = await create();
    expect(updateFlight(id, { notes: 'x' }).returnDestination).toBe('LCY');
    expect(updateFlight(id, { origin: 'JFK' }).returnDestination).toBeNull();
    expect(updateFlight(id, { origin: 'LHR', returnDestination: 'LGW' }).returnDestination).toBe('LGW');
    expect(() => updateFlight(id, { returnDestination: 'MAN' })).toThrow(/same area/);
    expect(updateFlight(id, { returnDestination: null }).returnDestination).toBeNull();
  });

  it('drops them when a rebooking leaves from another area', async () => {
    const { id } = await create({ searchMode: 'FlightNumber', airline: 'BA', flightNumber: '1', returnAirline: 'BA', returnFlightNumber: '2', purchasePrice: 300 });
    expect(rebookFlight(id, { newPrice: 250, origin: 'LGW' }).flight.returnDestination).toBe('LCY');
    expect(rebookFlight(id, { newPrice: 240, origin: 'MAN' }).flight.returnDestination).toBeNull();
  });

  it('restores them and search warnings from a backup, and shows them in the Public API', async () => {
    const { id } = await create();
    historyDb.insert(id, 310, 'Success', { searchWarnings: '["airline_prices_may_be_missing"]' });
    const backup = JSON.parse(JSON.stringify(exportBackupJson({ settings: false, secrets: false, flights: true })));
    importBackupJson(backup);
    const summary = serializePublicFlightSummary(flightDb.getAll()[0], 'USD');
    expect(summary).toMatchObject({ returnOrigin: null, returnDestination: 'LCY', searchWarnings: ['airline_prices_may_be_missing'] });
  });

  it('carries them from an email to a new booking and to a matched watch', async () => {
    const added = flightDb.getById(applyInboxEmail(enqueue()).flightId)!;
    expect(added).toMatchObject({ origin: 'LHR', returnDestination: 'LCY', tripType: 'round_trip' });
    const watched = await create({ returnDestination: null });
    applyInboxEmail(enqueue({ matchedFlightId: watched.id }));
    expect(flightDb.getById(watched.id)).toMatchObject({ status: 'Booked', returnDestination: 'LCY' });
    applyInboxEmail(enqueue({ matchedFlightId: watched.id, eventType: 'schedule_change', returnDestination: 'LGW' }));
    expect(flightDb.getById(watched.id)!.returnDestination).toBe('LGW');
    applyInboxEmail(enqueue({ matchedFlightId: watched.id, eventType: 'rebook', returnDestination: null }));
    expect(flightDb.getById(watched.id)!.returnDestination).toBeNull();
  });
});
