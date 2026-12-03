import db from './index';
import { ApiRequestLog } from '@/types';

export const apiRequestLogsDb = {
  insert: (entry: Omit<ApiRequestLog, 'id' | 'createdAt'> & { createdAt?: string }): void => {
    const createdAt = entry.createdAt || new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO api_request_logs (apiKeyId, keyPrefix, method, path, statusCode, ipAddress, durationMs, createdAt)
        VALUES (@apiKeyId, @keyPrefix, @method, @path, @statusCode, @ipAddress, @durationMs, @createdAt)
      `).run({
        apiKeyId: entry.apiKeyId ?? null,
        keyPrefix: entry.keyPrefix ?? null,
        method: entry.method.slice(0, 16),
        path: entry.path.slice(0, 255),
        statusCode: entry.statusCode,
        ipAddress: entry.ipAddress ? entry.ipAddress.slice(0, 64) : null,
        durationMs: entry.durationMs ?? null,
        createdAt,
      });

      // Indexed threshold pruning: retain most recent 1,000 API audit log rows
      const cutoff = db
        .prepare(`
          SELECT createdAt, id FROM api_request_logs
          ORDER BY createdAt DESC, id DESC
          LIMIT 1 OFFSET 1000
        `)
        .get() as { createdAt: string; id: number } | undefined;

      if (cutoff) {
        db.prepare(`
          DELETE FROM api_request_logs
          WHERE createdAt < ? OR (createdAt = ? AND id <= ?)
        `).run(cutoff.createdAt, cutoff.createdAt, cutoff.id);
      }
    });
    tx();
  },

  listRecent: (limit = 100): ApiRequestLog[] => {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    return db
      .prepare('SELECT * FROM api_request_logs ORDER BY createdAt DESC, id DESC LIMIT ?')
      .all(safeLimit) as ApiRequestLog[];
  },
};