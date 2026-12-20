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

import { emailQueueDb } from '@/db/emailQueue';
import { flightDb } from '@/db/flights';
import { settingsDb } from '@/db/settings';
import { applyEmailQueueItem } from '@/services/emailScanner/queueApplier';
import { emailQueueItemEditSchema } from '@/utils/validation';

type QueueInput = Parameters<typeof emailQueueDb.enqueue>[0];

const enqueue = (overrides: Partial<QueueInput> = {}) =>
  emailQueueDb.enqueue({
    accountId: null,
    accountLabel: 'Personal',
    emailDate: '2026-12-01T12:00:00.000Z',
    eventType: 'new_booking',
    dedupeKey: 'pnr:AB12CD|DL|452|2027-03-20|new_booking',
    pnr: 'AB12CD',
    airline: 'DL',
    flightNumber: '452',
    origin: 'DCA',
    destination: 'LAX',
    tripType: 'one_way',
    departureDate: '2027-03-20',
    price: 960,
    nonFareExtrasAmount: 60,
    currency: 'USD',
    isPoints: 0,
    confidence: 'high',
    parserSource: 'heuristic',
    ...overrides,
  } as QueueInput);

describe('applyEmailQueueItem: passenger count', () => {
  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
    settingsDb.update({ defaultPassengers: 2 });
  });

  afterEach(() => testDb.close());

  it('divides the total by the chosen passenger count for a new flight', () => {
    const { flightId } = applyEmailQueueItem(enqueue(), { passengers: 3 });
    expect(flightDb.getById(flightId)).toMatchObject({
      passengers: 3,
      purchasePrice: 300,
      nonFareExtrasAmount: 20,
    });
  });

  it('uses the default passenger setting when no count is given', () => {
    const { flightId } = applyEmailQueueItem(enqueue());
    expect(flightDb.getById(flightId)).toMatchObject({ passengers: 2, purchasePrice: 450 });
  });

  it('treats the total as one fare when one passenger is chosen over a larger default', () => {
    const { flightId } = applyEmailQueueItem(enqueue(), { passengers: 1 });
    expect(flightDb.getById(flightId)).toMatchObject({ passengers: 1, purchasePrice: 900 });
  });

  it("keeps a matched flight's own passenger count", () => {
    const matchedFlightId = flightDb.create({
      searchMode: 'Route',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2027-03-20',
      airline: 'ALL',
      fareTier: 'Standard',
      cabinClass: 'economy',
      passengers: 4,
      baselinePrice: 300,
      currentPrice: 300,
      disableNotifications: 0,
      nextCheckAt: '2026-12-19T12:00:00.000Z',
      status: 'Watching',
      isPaused: 0,
      noRedeye: 0,
      priceTrackingDirection: 'drop',
      monitorRouteAlternatives: 0,
      isManual: 0,
    });
    applyEmailQueueItem(enqueue({ matchedFlightId }), { passengers: 3 });
    expect(flightDb.getById(matchedFlightId)).toMatchObject({ passengers: 4, purchasePrice: 225 });
  });

  it('accepts only whole passenger counts from 1 to 9', () => {
    const isValid = (passengers: number) =>
      emailQueueItemEditSchema.safeParse({ passengers }).success;
    expect([1, 9].every(isValid)).toBe(true);
    expect([0, 10, 1.5].some(isValid)).toBe(false);
  });
});
