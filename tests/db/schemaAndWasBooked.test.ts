import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';

describe('greenfield SQLite schema constraints, indexes & cascades', () => {
  let conn: InstanceType<typeof Database>;

  beforeEach(() => {
    conn = new Database(':memory:');
    conn.pragma('foreign_keys = ON');
    initDb(conn);
  });

  afterEach(() => {
    conn.close();
  });

  it('persists wasBooked and enforces flights table-level invariants', () => {
    const now = new Date().toISOString();

    // Valid Booked flight with wasBooked = 1
    const info = conn
      .prepare(`
        INSERT INTO flights (
          searchMode, origin, destination, departureDate, airline,
          baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt
        ) VALUES ('Route', 'DCA', 'LAX', '2026-12-20', 'DL', 300, 300, 'Booked', 1, 0, 0, ?, ?, ?)
      `)
      .run(now, now, now);

    const row = conn
      .prepare('SELECT status, wasBooked, nextCheckAt, ignoredItineraries FROM flights WHERE id = ?')
      .get(info.lastInsertRowid) as {
      status: string;
      wasBooked: number;
      nextCheckAt: string | null;
      ignoredItineraries: string;
    };
    expect(row.wasBooked).toBe(1);
    expect(row.ignoredItineraries).toBe('[]');

    // Rejects invalid JSON in ignoredItineraries
    expect(() =>
      conn
        .prepare('UPDATE flights SET ignoredItineraries = ? WHERE id = ?')
        .run('not-valid-json', info.lastInsertRowid)
    ).toThrow(/CHECK constraint failed|malformed JSON/i);

    // Rejects manual flight that is not paused
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, origin, destination, departureDate, airline,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('FlightNumber', 'DCA', 'LAX', '2026-12-20', 'DL', 300, 300, 'Watching', 0, 0, 1, NULL, ?, ?)
        `)
        .run(now, now)
    ).toThrow(/CHECK constraint failed/i);

    // Rejects paused flight with non-null nextCheckAt
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, origin, destination, departureDate, airline,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('Route', 'DCA', 'LAX', '2026-12-20', 'DL', 300, 300, 'Watching', 0, 1, 0, ?, ?, ?)
        `)
        .run(now, now, now)
    ).toThrow(/CHECK constraint failed/i);

    // Rejects Past flight with non-null nextCheckAt
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, origin, destination, departureDate, airline,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('Route', 'DCA', 'LAX', '2026-12-20', 'DL', 300, 300, 'Past', 1, 0, 0, ?, ?, ?)
        `)
        .run(now, now, now)
    ).toThrow(/CHECK constraint failed/i);
  });

  it('creates idx_price_history_flight_checked and cascades price_history deletes', () => {
    const idx = conn
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_price_history_flight_checked'")
      .get() as { name: string } | undefined;
    expect(idx?.name).toBe('idx_price_history_flight_checked');

    const now = new Date().toISOString();
    const flightId = conn
      .prepare(`
        INSERT INTO flights (
          searchMode, origin, destination, departureDate, airline,
          baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt
        ) VALUES ('Route', 'JFK', 'LAX', '2026-12-20', 'AA', 250, 250, 'Watching', 0, 0, 0, ?, ?, ?)
      `)
      .run(now, now, now).lastInsertRowid;

    conn
      .prepare(`
        INSERT INTO price_history (flightId, price, status, sourceUsed, scraperEngine, checkedAt)
        VALUES (?, 250, 'Success', 'openfarescraper', 'kayak', ?)
      `)
      .run(flightId, now);

    expect(() =>
      conn
        .prepare(`
          INSERT INTO price_history (flightId, price, status, sourceUsed, scraperEngine, checkedAt)
          VALUES (?, 250, 'Success', 'openfarescraper', 'invalid_engine', ?)
        `)
        .run(flightId, now)
    ).toThrow(/CHECK constraint failed/i);

    const before = conn
      .prepare('SELECT COUNT(*) as c FROM price_history WHERE flightId = ?')
      .get(flightId) as { c: number };
    expect(before.c).toBe(1);

    conn.prepare('DELETE FROM flights WHERE id = ?').run(flightId);

    const after = conn
      .prepare('SELECT COUNT(*) as c FROM price_history WHERE flightId = ?')
      .get(flightId) as { c: number };
    expect(after.c).toBe(0);
  });

  it('enforces port, counter, and status CHECK constraints across auxiliary tables', () => {
    expect(() =>
      conn.prepare('UPDATE settings SET smtpPort = 70000 WHERE id = 1').run()
    ).toThrow(/CHECK constraint failed/i);

    expect(() =>
      conn.prepare('UPDATE auth_config SET sessionDurationDays = 0 WHERE id = 1').run()
    ).toThrow(/CHECK constraint failed/i);

    expect(() =>
      conn
        .prepare(`
          INSERT INTO datasource_logs (provider, status, queriedAt)
          VALUES ('serpapi', 'InvalidStatus', ?)
        `)
        .run(new Date().toISOString())
    ).toThrow(/CHECK constraint failed/i);
  });

  it('enforces passenger, baggage, and standard-fare estimation CHECK bounds on flights and settings', () => {
    const now = new Date().toISOString();

    const defaultSettings = conn
      .prepare(
        'SELECT defaultPassengers, defaultCarryOnBags, defaultCheckedBags, defaultEstimateStandardWithBag FROM settings WHERE id = 1'
      )
      .get() as Record<string, number>;
    expect(defaultSettings).toEqual({
      defaultPassengers: 1,
      defaultCarryOnBags: 0,
      defaultCheckedBags: 0,
      defaultEstimateStandardWithBag: 1,
    });

    expect(() =>
      conn.prepare('UPDATE settings SET defaultPassengers = 10 WHERE id = 1').run()
    ).toThrow(/CHECK constraint failed/i);
    expect(() =>
      conn.prepare('UPDATE settings SET defaultCarryOnBags = 2 WHERE id = 1').run()
    ).toThrow(/CHECK constraint failed/i);
    expect(() =>
      conn.prepare('UPDATE settings SET defaultCheckedBags = 3 WHERE id = 1').run()
    ).toThrow(/CHECK constraint failed/i);

    const validInfo = conn
      .prepare(`
        INSERT INTO flights (
          searchMode, origin, destination, departureDate, airline,
          passengers, carryOnBags, checkedBags, estimateStandardWithBag,
          baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt
        ) VALUES ('Route', 'JFK', 'LHR', '2026-12-20', 'ALL', 4, 1, 2, 0, 600, 600, 'Watching', 0, 0, 0, ?, ?, ?)
      `)
      .run(now, now, now);

    const row = conn
      .prepare(
        'SELECT passengers, carryOnBags, checkedBags, estimateStandardWithBag FROM flights WHERE id = ?'
      )
      .get(validInfo.lastInsertRowid) as Record<string, number>;
    expect(row).toEqual({
      passengers: 4,
      carryOnBags: 1,
      checkedBags: 2,
      estimateStandardWithBag: 0,
    });

    expect(() =>
      conn
        .prepare('UPDATE flights SET passengers = 0 WHERE id = ?')
        .run(validInfo.lastInsertRowid)
    ).toThrow(/CHECK constraint failed/i);
    expect(() =>
      conn
        .prepare('UPDATE flights SET checkedBags = 3 WHERE id = ?')
        .run(validInfo.lastInsertRowid)
    ).toThrow(/CHECK constraint failed/i);

    // Enforces non-negative nonFareExtrasAmount CHECK constraints on flights and inbox_emails
    conn
      .prepare('UPDATE flights SET nonFareExtrasAmount = 45.5 WHERE id = ?')
      .run(validInfo.lastInsertRowid);
    const extrasRow = conn
      .prepare('SELECT nonFareExtrasAmount FROM flights WHERE id = ?')
      .get(validInfo.lastInsertRowid) as { nonFareExtrasAmount: number | null };
    expect(extrasRow.nonFareExtrasAmount).toBe(45.5);

    expect(() =>
      conn
        .prepare('UPDATE flights SET nonFareExtrasAmount = -5 WHERE id = ?')
        .run(validInfo.lastInsertRowid)
    ).toThrow(/CHECK constraint failed/i);

    expect(() =>
      conn
        .prepare(`
          INSERT INTO inbox_emails (
            accountLabel, eventType, dedupeKey, price, nonFareExtrasAmount, createdAt
          ) VALUES ('Fastmail', 'new_booking', 'pnr:TEST01', 300, -10, ?)
        `)
        .run(now)
    ).toThrow(/CHECK constraint failed/i);
  });

  it('persists round-trip fields and enforces tripType/returnDate CHECK invariants', () => {
    const now = new Date().toISOString();

    const rtInfo = conn
      .prepare(`
        INSERT INTO flights (
          searchMode, tripType, origin, destination, departureDate, returnDate,
          airline, flightNumber, returnAirline, returnFlightNumber,
          baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt
        ) VALUES ('FlightNumber', 'round_trip', 'JFK', 'LHR', '2026-12-20', '2026-12-28', 'BA', '178', 'BA', '177', 720, 720, 'Watching', 0, 0, 0, ?, ?, ?)
      `)
      .run(now, now, now);

    const row = conn
      .prepare('SELECT tripType, returnDate, returnAirline, returnFlightNumber FROM flights WHERE id = ?')
      .get(rtInfo.lastInsertRowid) as Record<string, unknown>;
    expect(row).toEqual({
      tripType: 'round_trip',
      returnDate: '2026-12-28',
      returnAirline: 'BA',
      returnFlightNumber: '177',
    });

    // Rejects round_trip with NULL returnDate
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, tripType, origin, destination, departureDate, returnDate, airline,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('Route', 'round_trip', 'JFK', 'LHR', '2026-12-20', NULL, 'ALL', 700, 700, 'Watching', 0, 0, 0, ?, ?, ?)
        `)
        .run(now, now, now)
    ).toThrow(/CHECK constraint failed/i);

    // Rejects round_trip with returnDate before departureDate
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, tripType, origin, destination, departureDate, returnDate, airline,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('Route', 'round_trip', 'JFK', 'LHR', '2026-12-20', '2026-12-18', 'ALL', 700, 700, 'Watching', 0, 0, 0, ?, ?, ?)
        `)
        .run(now, now, now)
    ).toThrow(/CHECK constraint failed/i);
  });

  it('persists departureFlexDays on one-way Route watches and enforces CHECK bounds and meteredFlexMultiCreditEnabled', () => {
    const now = new Date().toISOString();

    const defaultFlag = conn
      .prepare('SELECT meteredFlexMultiCreditEnabled FROM settings WHERE id = 1')
      .get() as { meteredFlexMultiCreditEnabled: number };
    expect(defaultFlag.meteredFlexMultiCreditEnabled).toBe(0);

    expect(() =>
      conn.prepare('UPDATE settings SET meteredFlexMultiCreditEnabled = 2 WHERE id = 1').run()
    ).toThrow(/CHECK constraint failed/i);

    const flexInfo = conn
      .prepare(`
        INSERT INTO flights (
          searchMode, tripType, origin, destination, departureDate, departureFlexDays, airline,
          baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt
        ) VALUES ('Route', 'one_way', 'DCA', 'LAX', '2026-12-20', 3, 'ALL', 300, 300, 'Watching', 0, 0, 0, ?, ?, ?)
      `)
      .run(now, now, now);

    const row = conn
      .prepare('SELECT departureFlexDays FROM flights WHERE id = ?')
      .get(flexInfo.lastInsertRowid) as { departureFlexDays: number };
    expect(row.departureFlexDays).toBe(3);

    // Rejects departureFlexDays > 3
    expect(() =>
      conn
        .prepare('UPDATE flights SET departureFlexDays = 4 WHERE id = ?')
        .run(flexInfo.lastInsertRowid)
    ).toThrow(/CHECK constraint failed/i);

    // Rejects departureFlexDays > 0 on FlightNumber mode
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, tripType, origin, destination, departureDate, departureFlexDays, airline, flightNumber,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('FlightNumber', 'one_way', 'DCA', 'LAX', '2026-12-20', 2, 'DL', '452', 300, 300, 'Watching', 0, 0, 0, ?, ?, ?)
        `)
        .run(now, now, now)
    ).toThrow(/CHECK constraint failed/i);

    // Rejects departureFlexDays > 0 on round_trip
    expect(() =>
      conn
        .prepare(`
          INSERT INTO flights (
            searchMode, tripType, origin, destination, departureDate, returnDate, departureFlexDays, airline,
            baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
            createdAt, updatedAt
          ) VALUES ('Route', 'round_trip', 'DCA', 'LAX', '2026-12-20', '2026-12-28', 1, 'ALL', 500, 500, 'Watching', 0, 0, 0, ?, ?, ?)
        `)
        .run(now, now, now)
    ).toThrow(/CHECK constraint failed/i);
  });

  it('persists operatingPnr on flights and multi-leg JSON + operatingPnr on inbox_emails with json_valid CHECKs', () => {
    const now = new Date().toISOString();
    const legsJson = JSON.stringify([
      { airline: 'AA', flightNumber: '452', origin: 'DCA', destination: 'JFK', pnr: 'AA1234' },
      { airline: 'BA', flightNumber: '178', origin: 'JFK', destination: 'LHR', pnr: 'BA5678' },
    ]);

    const flightId = conn
      .prepare(`
        INSERT INTO flights (
          searchMode, origin, destination, departureDate, airline, flightNumber, legs,
          pnr, operatingPnr, baselinePrice, currentPrice, status, wasBooked, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt
        ) VALUES ('FlightNumber', 'DCA', 'LHR', '2026-12-20', 'AA', '452', ?, 'AS9999', 'AA1234', 300, 300, 'Booked', 1, 0, 0, ?, ?, ?)
      `)
      .run(legsJson, now, now, now).lastInsertRowid;

    const flightRow = conn
      .prepare('SELECT pnr, operatingPnr, legs FROM flights WHERE id = ?')
      .get(flightId) as { pnr: string; operatingPnr: string; legs: string };
    expect(flightRow).toEqual({ pnr: 'AS9999', operatingPnr: 'AA1234', legs: legsJson });

    const inboxEmailId = conn
      .prepare(`
        INSERT INTO inbox_emails (
          accountLabel, eventType, dedupeKey, pnr, operatingPnr, legs, returnLegs, createdAt
        ) VALUES ('Personal', 'new_booking', 'pnr:AS9999', 'AS9999', 'AA1234', ?, NULL, ?)
      `)
      .run(legsJson, now).lastInsertRowid;

    const inboxEmailRow = conn
      .prepare('SELECT pnr, operatingPnr, legs, returnLegs FROM inbox_emails WHERE id = ?')
      .get(inboxEmailId) as { pnr: string; operatingPnr: string; legs: string; returnLegs: string | null };
    expect(inboxEmailRow).toEqual({
      pnr: 'AS9999',
      operatingPnr: 'AA1234',
      legs: legsJson,
      returnLegs: null,
    });

    expect(() =>
      conn
        .prepare(`
          INSERT INTO inbox_emails (
            accountLabel, eventType, dedupeKey, legs, createdAt
          ) VALUES ('Personal', 'new_booking', 'pnr:BADJSON', 'not-json', ?)
        `)
        .run(now)
    ).toThrow(/CHECK constraint failed|malformed JSON/i);
  });
});