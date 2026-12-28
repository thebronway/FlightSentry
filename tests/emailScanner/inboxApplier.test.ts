import Database from 'better-sqlite3';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

import { inboxEmailsDb } from '@/db/inboxEmails';
import { flightDb } from '@/db/flights';
import { applyInboxEmail } from '@/services/emailScanner/inboxApplier';
import { parseFlightLegs } from '@/utils/flightLegs';

describe('applyInboxEmail: multi-leg conversion, partner PNR & async scheduling', () => {
  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });

  afterEach(() => {
    testDb.close();
  });

  it('applies a multi-leg connecting round-trip booking with operatingPnr and schedules async check immediately', () => {
    const outLegs = JSON.stringify([
      { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA1111' },
      { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA2222' },
    ]);
    const retLegs = JSON.stringify([
      { airline: 'BA', flightNumber: '177', origin: 'LHR', destination: 'JFK', pnr: 'BA2222' },
      { airline: 'AA', flightNumber: '453', origin: 'JFK', destination: 'DCA', pnr: 'AA1111' },
    ]);

    const inboxEmailId = inboxEmailsDb.enqueue({
      accountId: null,
      accountLabel: 'Personal',
      messageId: 'msg-rt-multileg@example.com',
      emailSubject: 'Your Trip Confirmation - AS9999',
      emailFrom: 'confirmations@alaskaair.com',
      emailDate: '2026-12-01T12:00:00.000Z',
      eventType: 'new_booking',
      dedupeKey: 'pnr:AS9999|AA|452|2026-12-20|new_booking',
      pnr: 'AS9999',
      operatingPnr: 'AA1111',
      airline: 'AA',
      flightNumber: '452',
      legs: outLegs,
      origin: 'DCA',
      destination: 'LHR',
      tripType: 'round_trip',
      departureDate: '2026-12-20',
      departureTime: '15:30',
      arrivalTime: '07:55',
      returnDate: '2026-12-28',
      returnDepartureTime: '13:15',
      returnArrivalTime: '20:40',
      returnAirline: 'BA',
      returnFlightNumber: '177',
      returnLegs: retLegs,
      cabinClass: 'economy',
      fareTier: 'Standard',
      price: 685,
      nonFareExtrasAmount: null,
      currency: 'USD',
      isPoints: 0,
      taxesAmount: null,
      taxesCurrency: null,
      transactionDate: '2026-12-01',
      matchedFlightId: null,
      confidence: 'high',
      parserSource: 'heuristic',
    });

    const beforeMs = Date.now();
    const res = applyInboxEmail(inboxEmailId);

    const created = flightDb.getById(res.flightId)!;
    expect(created.status).toBe('Booked');
    expect(created.tripType).toBe('round_trip');
    expect(created.pnr).toBe('AS9999');
    expect(created.operatingPnr).toBe('AA1111');
    expect(created.purchasePrice).toBe(685);
    expect(created.isManual).toBe(0);
    expect(created.isPaused).toBe(0);
    expect(created.nextCheckAt).toBeTruthy();
    expect(Date.parse(created.nextCheckAt!)).toBeGreaterThanOrEqual(beforeMs - 1000);
    expect(Date.parse(created.nextCheckAt!)).toBeLessThanOrEqual(Date.now() + 1000);

    const savedOutLegs = parseFlightLegs(created.legs);
    const savedRetLegs = parseFlightLegs(created.returnLegs);
    expect(savedOutLegs).toHaveLength(2);
    expect(savedOutLegs[0].pnr).toBe('AA1111');
    expect(savedOutLegs[1].pnr).toBe('BA2222');
    expect(savedRetLegs).toHaveLength(2);
    expect(inboxEmailsDb.getById(inboxEmailId)?.status).toBe('applied');
  });

  it('converts a matched Watching Route flight in place with multi-leg chain and schedules async check', () => {
    const watchedId = flightDb.create({
      searchMode: 'Route',
      origin: 'WAS',
      destination: 'LHR',
      departureDate: '2026-12-20',
      airline: 'ALL',
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 750,
      currentPrice: 710,
      disableNotifications: 0,
      nextCheckAt: '2026-12-19T12:00:00.000Z',
      status: 'Watching',
      isPaused: 0,
      noRedeye: 0,
      priceTrackingDirection: 'drop',
      monitorRouteAlternatives: 0,
      isManual: 0,
    });

    const outLegs = JSON.stringify([
      { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA4P2Q' },
      { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR' },
    ]);

    const inboxEmailId = inboxEmailsDb.enqueue({
      accountId: null,
      accountLabel: 'Personal',
      messageId: 'msg-convert@example.com',
      emailSubject: 'Booked',
      emailFrom: 'confirmations@alaskaair.com',
      emailDate: '2026-12-01T12:00:00.000Z',
      eventType: 'new_booking',
      dedupeKey: 'pnr:AS7K9M|AA|452|2026-12-20|new_booking',
      pnr: 'AS7K9M',
      operatingPnr: 'AA4P2Q',
      airline: 'AA',
      flightNumber: '452',
      legs: outLegs,
      origin: 'DCA',
      destination: 'LHR',
      tripType: 'one_way',
      departureDate: '2026-12-20',
      departureTime: '15:30',
      arrivalTime: '07:55',
      returnDate: null,
      returnDepartureTime: null,
      returnArrivalTime: null,
      returnAirline: null,
      returnFlightNumber: null,
      returnLegs: null,
      cabinClass: 'economy',
      fareTier: 'Standard',
      price: 690,
      nonFareExtrasAmount: null,
      currency: 'USD',
      isPoints: 0,
      taxesAmount: null,
      taxesCurrency: null,
      transactionDate: '2026-12-01',
      matchedFlightId: watchedId,
      confidence: 'high',
      parserSource: 'heuristic',
    });

    const res = applyInboxEmail(inboxEmailId);
    expect(res.flightId).toBe(watchedId);

    const updated = flightDb.getById(watchedId)!;
    expect(updated.status).toBe('Booked');
    expect(updated.searchMode).toBe('FlightNumber');
    expect(updated.pnr).toBe('AS7K9M');
    expect(updated.operatingPnr).toBe('AA4P2Q');
    expect(parseFlightLegs(updated.legs)).toHaveLength(2);
    expect(updated.nextCheckAt).toBeTruthy();
    expect(Date.parse(updated.nextCheckAt!)).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it('blocks applying a points award item with missing points until edited via overrides', () => {
    const inboxEmailId = inboxEmailsDb.enqueue({
      accountId: null,
      accountLabel: 'Personal',
      messageId: 'msg-award-nopoints@example.com',
      emailSubject: 'Award Confirmation',
      emailFrom: 'confirmations@alaskaair.com',
      emailDate: '2026-12-01T12:00:00.000Z',
      eventType: 'new_booking',
      dedupeKey: 'pnr:AS9X2P|AS|443|2026-12-20|new_booking',
      pnr: 'AS9X2P',
      operatingPnr: null,
      airline: 'AS',
      flightNumber: '443',
      legs: null,
      origin: 'BWI',
      destination: 'SEA',
      tripType: 'one_way',
      departureDate: '2026-12-20',
      departureTime: '08:15',
      arrivalTime: '11:25',
      returnDate: null,
      returnDepartureTime: null,
      returnArrivalTime: null,
      returnAirline: null,
      returnFlightNumber: null,
      returnLegs: null,
      cabinClass: 'economy',
      fareTier: 'Standard',
      price: null,
      nonFareExtrasAmount: null,
      currency: 'PTS',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
      transactionDate: '2026-12-01',
      matchedFlightId: null,
      confidence: 'high',
      parserSource: 'heuristic',
    });

    expect(() => applyInboxEmail(inboxEmailId)).toThrow(/Points redeemed must be greater than 0/i);

    const applied = applyInboxEmail(inboxEmailId, { price: 22500 });
    const created = flightDb.getById(applied.flightId)!;
    expect(created.purchasePrice).toBe(22500);
    expect(created.taxesAmount).toBe(25.6);
    expect(created.isManual).toBe(1);
    expect(created.nextCheckAt).toBeNull();
  });

  it('serializes array-form legs, returnLegs, and operatingPnr overrides cleanly on approval and schedule updates', () => {
    const inboxEmailId = inboxEmailsDb.enqueue({
      accountId: null,
      accountLabel: 'Personal',
      messageId: 'msg-override-legs@example.com',
      emailSubject: 'Booking Confirmation',
      emailFrom: 'confirmations@alaskaair.com',
      emailDate: '2026-12-01T12:00:00.000Z',
      eventType: 'new_booking',
      dedupeKey: 'pnr:AS5555|AA|452|2026-12-20|new_booking',
      pnr: 'AS5555',
      operatingPnr: null,
      airline: 'AA',
      flightNumber: '452',
      legs: null,
      origin: 'DCA',
      destination: 'LHR',
      tripType: 'one_way',
      departureDate: '2026-12-20',
      departureTime: '15:30',
      arrivalTime: '07:55',
      returnDate: null,
      returnDepartureTime: null,
      returnArrivalTime: null,
      returnAirline: null,
      returnFlightNumber: null,
      returnLegs: null,
      cabinClass: 'economy',
      fareTier: 'Standard',
      price: null,
      nonFareExtrasAmount: null,
      currency: 'USD',
      isPoints: 0,
      taxesAmount: null,
      taxesCurrency: null,
      transactionDate: '2026-12-01',
      matchedFlightId: null,
      confidence: 'high',
      parserSource: 'heuristic',
    });

    const applied = applyInboxEmail(inboxEmailId, {
      price: 720,
      operatingPnr: 'AA7777',
      legs: [
        { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA7777' },
        { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
      ],
    });

    const created = flightDb.getById(applied.flightId)!;
    expect(created.pnr).toBe('AS5555');
    expect(created.operatingPnr).toBe('AA7777');
    expect(parseFlightLegs(created.legs)).toEqual([
      { airline: 'AA', bookingAirline: null, flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA7777' },
      { airline: 'BA', bookingAirline: null, flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA8888' },
    ]);

    const schedId = inboxEmailsDb.enqueue({
      accountId: null,
      accountLabel: 'Personal',
      messageId: 'msg-sched-legs@example.com',
      emailSubject: 'Schedule Change',
      emailFrom: 'confirmations@alaskaair.com',
      emailDate: '2026-12-02T12:00:00.000Z',
      eventType: 'schedule_change',
      dedupeKey: 'pnr:AS5555|AA|454|2026-12-20|schedule_change',
      pnr: 'AS5555',
      operatingPnr: 'AA9999',
      airline: 'AA',
      flightNumber: '454',
      legs: null,
      origin: 'DCA',
      destination: 'LHR',
      tripType: 'one_way',
      departureDate: '2026-12-20',
      departureTime: '16:00',
      arrivalTime: '08:15',
      returnDate: null,
      returnDepartureTime: null,
      returnArrivalTime: null,
      returnAirline: null,
      returnFlightNumber: null,
      returnLegs: null,
      cabinClass: 'economy',
      fareTier: 'Standard',
      price: null,
      nonFareExtrasAmount: null,
      currency: null,
      isPoints: 0,
      taxesAmount: null,
      taxesCurrency: null,
      transactionDate: '2026-12-02',
      matchedFlightId: created.id,
      confidence: 'high',
      parserSource: 'heuristic',
    });

    applyInboxEmail(schedId, {
      legs: [
        { airline: 'AA', flightNumber: '454', origin: 'DCA', destination: 'BOS', pnr: 'AA9999' },
        { airline: 'BA', flightNumber: '202', origin: 'BOS', destination: 'LHR', pnr: 'BA8888' },
      ],
    });

    const updated = flightDb.getById(created.id)!;
    expect(updated.operatingPnr).toBe('AA9999');
    expect(updated.flightNumber).toBe('454');
    expect(parseFlightLegs(updated.legs)).toEqual([
      { airline: 'AA', bookingAirline: null, flightNumber: '454', origin: 'DCA', destination: 'BOS', pnr: 'AA9999' },
      { airline: 'BA', bookingAirline: null, flightNumber: '202', origin: 'BOS', destination: 'LHR', pnr: 'BA8888' },
    ]);

    // Auto-derives operatingPnr from edited multi-leg PNRs when top-level operatingPnr override is omitted
    const autoSyncId = inboxEmailsDb.enqueue({
      accountId: null,
      accountLabel: 'Personal',
      messageId: 'msg-autosync-legs@example.com',
      emailSubject: 'Partner Award Booking',
      emailFrom: 'reservation@email.alaskaair.com',
      emailDate: '2026-12-16T08:24:46.000Z',
      eventType: 'new_booking',
      dedupeKey: 'pnr:JLRVLK|AA|4551|2027-06-02|new_booking',
      pnr: 'JLRVLK',
      operatingPnr: 'OLD111',
      airline: 'AA',
      flightNumber: '4551',
      legs: JSON.stringify([
        { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK', pnr: 'OLD111' },
        { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR', pnr: 'OLD111' },
      ]),
      origin: 'DCA',
      destination: 'LHR',
      tripType: 'one_way',
      departureDate: '2027-06-02',
      departureTime: '06:00',
      arrivalTime: '21:00',
      returnDate: null,
      returnDepartureTime: null,
      returnArrivalTime: null,
      returnAirline: null,
      returnFlightNumber: null,
      returnLegs: null,
      cabinClass: 'economy',
      fareTier: 'Standard',
      price: 22500,
      nonFareExtrasAmount: null,
      currency: 'Atmos miles',
      isPoints: 1,
      taxesAmount: 25.6,
      taxesCurrency: 'USD',
      transactionDate: '2026-12-16',
      matchedFlightId: null,
      confidence: 'high',
      parserSource: 'schema_org',
    });

    const syncedRes = applyInboxEmail(autoSyncId, {
      legs: [
        { airline: 'AA', flightNumber: '4551', origin: 'DCA', destination: 'JFK', pnr: 'FAPMKH' },
        { airline: 'AA', flightNumber: '1535', origin: 'JFK', destination: 'LHR', pnr: 'FAPMKH' },
      ],
    });
    const syncedFlight = flightDb.getById(syncedRes.flightId)!;
    expect(syncedFlight.pnr).toBe('JLRVLK');
    expect(syncedFlight.operatingPnr).toBe('FAPMKH');
  });
});