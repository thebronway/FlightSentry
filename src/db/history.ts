import db from './index';
import { PriceHistory, ScraperEngine } from '../types';

export const historyDb = {
  getByFlightId: (flightId: number): PriceHistory[] => {
    return db
      .prepare('SELECT * FROM price_history WHERE flightId = ? ORDER BY checkedAt DESC, id DESC')
      .all(flightId) as PriceHistory[];
  },

  getPageByFlightId: (flightId: number, limit: number, offset: number): PriceHistory[] => {
    return db
      .prepare('SELECT * FROM price_history WHERE flightId = ? ORDER BY checkedAt DESC, id DESC LIMIT ? OFFSET ?')
      .all(flightId, limit, offset) as PriceHistory[];
  },

  countByFlightId: (flightId: number): number => {
    const row = db
      .prepare('SELECT COUNT(*) as count FROM price_history WHERE flightId = ?')
      .get(flightId) as { count: number } | undefined;
    return row?.count ?? 0;
  },

  insert: (
    flightId: number,
    price: number,
    status: string,
    details?: {
      airline?: string | null;
      flightNumber?: string | null;
      metadata?: string | null;
      degradedFilters?: string | null;
      searchWarnings?: string | null;
      standardFareEstimated?: 0 | 1 | boolean;
      sourceUsed?: string | null;
      scraperEngine?: ScraperEngine | null;
      checkedAt?: string | null;
    }
  ): void => {
    const stmt = db.prepare(`
      INSERT INTO price_history (flightId, price, status, airline, flightNumber, metadata, degradedFilters, searchWarnings, standardFareEstimated, sourceUsed, scraperEngine, checkedAt)
      VALUES (@flightId, @price, @status, @airline, @flightNumber, @metadata, @degradedFilters, @searchWarnings, @standardFareEstimated, @sourceUsed, @scraperEngine, @checkedAt)
    `);
    stmt.run({
      flightId,
      price,
      status,
      airline: details?.airline ?? null,
      flightNumber: details?.flightNumber ?? null,
      metadata: details?.metadata ?? null,
      degradedFilters: details?.degradedFilters ?? null,
      searchWarnings: details?.searchWarnings ?? null,
      standardFareEstimated: details?.standardFareEstimated ? 1 : 0,
      sourceUsed: details?.sourceUsed ?? null,
      scraperEngine: details?.scraperEngine ?? null,
      checkedAt: details?.checkedAt || new Date().toISOString(),
    });
  },
  
  latestId: (flightId: number): number => {
    const row = db
      .prepare('SELECT MAX(id) AS id FROM price_history WHERE flightId = ?')
      .get(flightId) as { id: number | null };
    return row.id ?? 0;
  },

  idsAfter: (flightId: number, afterId: number): number[] => {
    const rows = db
      .prepare('SELECT id FROM price_history WHERE flightId = ? AND id > ? ORDER BY id ASC')
      .all(flightId, afterId) as Array<{ id: number }>;
    return rows.map((r) => r.id);
  },

  deleteById: (flightId: number, id: number): void => {
    db.prepare('DELETE FROM price_history WHERE flightId = ? AND id = ?').run(flightId, id);
  },

  deleteByFlightId: (flightId: number): void => {
    db.prepare('DELETE FROM price_history WHERE flightId = ?').run(flightId);
  }
};