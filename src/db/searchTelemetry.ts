import db from './index';
import { SearchTelemetryItem } from '../types';

export const searchTelemetryDb = {
  upsert: (item: SearchTelemetryItem): void => {
    db.prepare(`
      INSERT INTO search_telemetry (
        id, flightId, searchKind, context, route, flightNumber, departureDate,
        activeProvider, providerLabel, status, subStatus, failoverReason,
        previousProvider, previousProviderLabel, attemptNumber, totalProviders,
        startedAt, updatedAt, completedAt
      ) VALUES (
        @id, @flightId, @searchKind, @context, @route, @flightNumber, @departureDate,
        @activeProvider, @providerLabel, @status, @subStatus, @failoverReason,
        @previousProvider, @previousProviderLabel, @attemptNumber, @totalProviders,
        @startedAt, @updatedAt, @completedAt
      )
      ON CONFLICT(id) DO UPDATE SET
        activeProvider = excluded.activeProvider,
        providerLabel = excluded.providerLabel,
        status = excluded.status,
        subStatus = excluded.subStatus,
        failoverReason = excluded.failoverReason,
        previousProvider = excluded.previousProvider,
        previousProviderLabel = excluded.previousProviderLabel,
        attemptNumber = excluded.attemptNumber,
        totalProviders = excluded.totalProviders,
        updatedAt = excluded.updatedAt,
        completedAt = excluded.completedAt
    `).run({
      id: item.id,
      flightId: item.flightId ?? null,
      searchKind: item.searchKind,
      context: item.context,
      route: item.route ?? null,
      flightNumber: item.flightNumber ?? null,
      departureDate: item.departureDate ?? null,
      activeProvider: item.activeProvider,
      providerLabel: item.providerLabel,
      status: item.status,
      subStatus: item.subStatus ?? null,
      failoverReason: item.failoverReason ?? null,
      previousProvider: item.previousProvider ?? null,
      previousProviderLabel: item.previousProviderLabel ?? null,
      attemptNumber: item.attemptNumber,
      totalProviders: item.totalProviders,
      startedAt: item.startedAt,
      updatedAt: item.updatedAt,
      completedAt: item.completedAt ?? null,
    });
  },

  update: (id: string, patch: Partial<Omit<SearchTelemetryItem, 'id'>>): void => {
    const sets: string[] = [];
    const params: Record<string, unknown> = { id };

    const fields: Array<keyof Omit<SearchTelemetryItem, 'id'>> = [
      'activeProvider',
      'providerLabel',
      'status',
      'subStatus',
      'failoverReason',
      'previousProvider',
      'previousProviderLabel',
      'attemptNumber',
      'totalProviders',
      'updatedAt',
      'completedAt',
    ];

    for (const field of fields) {
      if (patch[field] !== undefined) {
        sets.push(`${field} = @${field}`);
        params[field] = patch[field];
      }
    }

    if (sets.length === 0) return;
    db.prepare(`UPDATE search_telemetry SET ${sets.join(', ')} WHERE id = @id`).run(params);
  },

  getActiveAndRecent: (recentWindowMs: number = 8000): SearchTelemetryItem[] => {
    const nowMs = Date.now();
    const staleInFlightCutoff = new Date(nowMs - 330_000).toISOString();
    const recentCompletedCutoff = new Date(nowMs - recentWindowMs).toISOString();

    return db
      .prepare(`
        SELECT * FROM search_telemetry
        WHERE (completedAt IS NULL AND updatedAt >= @staleInFlightCutoff)
           OR completedAt >= @recentCompletedCutoff
        ORDER BY startedAt ASC
      `)
      .all({ staleInFlightCutoff, recentCompletedCutoff }) as SearchTelemetryItem[];
  },

  pruneStale: (): void => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const staleInFlightCutoff = new Date(nowMs - 330_000).toISOString();
    const pruneCutoff = new Date(nowMs - 420_000).toISOString();

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE search_telemetry
        SET status = 'failed', completedAt = @nowIso, updatedAt = @nowIso
        WHERE completedAt IS NULL AND updatedAt < @staleInFlightCutoff
      `).run({ nowIso, staleInFlightCutoff });

      db.prepare(`
        DELETE FROM search_telemetry WHERE updatedAt < @pruneCutoff
      `).run({ pruneCutoff });
    });
    tx();
  },
};