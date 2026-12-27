import Database from 'better-sqlite3';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { scheduleAlertsDb } from '@/db/scheduleChanges';
import { exportBackupJson, importBackupJson } from '@/services/backup';

const entry = (flightNumber: string, departs: string) => ({
  airline: 'UA',
  flightNumber,
  origin: 'IAD',
  destination: 'SFO',
  departureTime: `2027-04-01 ${departs}`,
  arrivalTime: null,
  stops: 0,
  price: 314,
});

describe('backup: schedule change alerts', () => {
  beforeAll(() => {
    process.env.ENCRYPTION_SECRET = 'vitest-backup-encryption-secret-32-chars';
  });

  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });

  afterEach(() => {
    testDb.close();
  });

  it('exports alerts with flights and restores them onto the new flight ids', () => {
    const flightId = flightDb.create({
      searchMode: 'FlightNumber',
      origin: 'WAS',
      destination: 'SFO',
      departureDate: '2027-04-01',
      airline: 'UA',
      flightNumber: '1858',
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 314,
      currentPrice: 314,
      disableNotifications: 0,
      nextCheckAt: '2026-12-27T12:00:00.000Z',
      status: 'Watching',
      isPaused: 0,
      noRedeye: 0,
    } as Parameters<typeof flightDb.create>[0]);
    scheduleAlertsDb.insert({
      flightId,
      kind: 'renumbered',
      previous: entry('1858', '15:50'),
      suggestion: entry('1215', '15:53'),
      options: [entry('1434', '12:35')],
      missCount: 2,
      state: 'pending',
    });

    const payload = exportBackupJson({ settings: false, secrets: false, flights: true });
    expect(payload.scheduleAlerts).toHaveLength(1);

    testDb.prepare('DELETE FROM flights').run();
    testDb.prepare("DELETE FROM sqlite_sequence WHERE name = 'flights'").run();
    flightDb.create({ ...(payload.flights![0] as any), flightNumber: '9999' }); // Shift ids on restore

    const summary = importBackupJson(JSON.parse(JSON.stringify(payload)));
    expect(summary.scheduleAlertsImported).toBe(1);

    const restoredFlight = flightDb.getAll().find((f) => f.flightNumber === '1858')!;
    const [alert] = scheduleAlertsDb.getByFlightId(restoredFlight.id);
    expect(alert.kind).toBe('renumbered');
    expect(alert.suggestion?.flightNumber).toBe('1215');
    expect(alert.options).toHaveLength(1);
  });
});
