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
        INSERT INTO price_history (flightId, price, status, checkedAt)
        VALUES (?, 250, 'Success', ?)
      `)
      .run(flightId, now);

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
});