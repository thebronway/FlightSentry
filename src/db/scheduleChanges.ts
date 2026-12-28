import db from './index';
import type {
  ScheduleAlert,
  ScheduleAlertKind,
  ScheduleAlertState,
  ScheduleBaseline,
  ScheduleEntry,
} from '../types';

interface BaselineRow {
  flightId: number;
  watchKey: string;
  entries: string;
  missCount: number;
  capturedAt: string;
  updatedAt: string;
}

interface AlertRow {
  id: number;
  flightId: number;
  kind: ScheduleAlertKind;
  previous: string;
  suggestion: string | null;
  options: string;
  missCount: number;
  state: ScheduleAlertState;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toBaseline(row: BaselineRow): ScheduleBaseline {
  return { ...row, entries: parseJson<ScheduleEntry[]>(row.entries, []) };
}

function toAlert(row: AlertRow): ScheduleAlert {
  return {
    ...row,
    previous: parseJson<ScheduleEntry>(row.previous, null as unknown as ScheduleEntry),
    suggestion: parseJson<ScheduleEntry | null>(row.suggestion, null),
    options: parseJson<ScheduleEntry[]>(row.options, []),
  };
}

export interface NewScheduleAlert {
  flightId: number;
  kind: ScheduleAlertKind;
  previous: ScheduleEntry;
  suggestion: ScheduleEntry | null;
  options: ScheduleEntry[];
  missCount: number;
  state: ScheduleAlertState;
}

export const scheduleBaselinesDb = {
  get: (flightId: number): ScheduleBaseline | null => {
    const row = db
      .prepare('SELECT * FROM flight_schedule_baselines WHERE flightId = ?')
      .get(flightId) as BaselineRow | undefined;
    return row ? toBaseline(row) : null;
  },

  save: (baseline: Omit<ScheduleBaseline, 'capturedAt' | 'updatedAt'>): void => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO flight_schedule_baselines (flightId, watchKey, entries, missCount, capturedAt, updatedAt)
      VALUES (@flightId, @watchKey, @entries, @missCount, @now, @now)
      ON CONFLICT(flightId) DO UPDATE SET
        watchKey = excluded.watchKey,
        entries = excluded.entries,
        missCount = excluded.missCount,
        capturedAt = excluded.capturedAt,
        updatedAt = excluded.updatedAt
    `).run({
      flightId: baseline.flightId,
      watchKey: baseline.watchKey,
      entries: JSON.stringify(baseline.entries),
      missCount: baseline.missCount,
      now,
    });
  },

  setMissCount: (flightId: number, missCount: number): void => {
    db.prepare(
      'UPDATE flight_schedule_baselines SET missCount = ?, updatedAt = ? WHERE flightId = ?'
    ).run(missCount, new Date().toISOString(), flightId);
  },
};

export const scheduleAlertsDb = {
  getById: (id: number): ScheduleAlert | null => {
    const row = db
      .prepare('SELECT * FROM flight_schedule_alerts WHERE id = ?')
      .get(id) as AlertRow | undefined;
    return row ? toAlert(row) : null;
  },

  getPending: (): ScheduleAlert[] => {
    const rows = db
      .prepare("SELECT * FROM flight_schedule_alerts WHERE state = 'pending' ORDER BY id DESC")
      .all() as AlertRow[];
    return rows.map(toAlert);
  },

  countPending: (): number => {
    const row = db
      .prepare("SELECT COUNT(*) AS count FROM flight_schedule_alerts WHERE state = 'pending'")
      .get() as { count: number };
    return row.count;
  },

  getByFlightId: (flightId: number): ScheduleAlert[] => {
    const rows = db
      .prepare('SELECT * FROM flight_schedule_alerts WHERE flightId = ? ORDER BY id DESC')
      .all(flightId) as AlertRow[];
    return rows.map(toAlert);
  },

  getAll: (): ScheduleAlert[] => {
    const rows = db
      .prepare('SELECT * FROM flight_schedule_alerts ORDER BY id ASC')
      .all() as AlertRow[];
    return rows.map(toAlert);
  },

  /** Alerts the user handled since a time. Ones closed by a later check, and moved ignore rules, are left out. */
  getHandledSince: (since: string): ScheduleAlert[] => {
    const rows = db
      .prepare(`
        SELECT * FROM flight_schedule_alerts
        WHERE state IN ('accepted', 'dismissed') AND kind != 'ignore_moved' AND resolvedAt >= ?
        ORDER BY resolvedAt DESC, id DESC
      `)
      .all(since) as AlertRow[];
    return rows.map(toAlert);
  },

  /** Puts a handled alert back in the Inbox with the replacement it first suggested. */
  reopen: (id: number, suggestion: ScheduleEntry | null): void => {
    db.prepare(`
      UPDATE flight_schedule_alerts
      SET state = 'pending', suggestion = @suggestion, updatedAt = @now, resolvedAt = NULL
      WHERE id = @id
    `).run({ id, suggestion: suggestion ? JSON.stringify(suggestion) : null, now: new Date().toISOString() });
  },

  insert: (alert: NewScheduleAlert): number => {
    const now = new Date().toISOString();
    const resolved = alert.state === 'pending' ? null : now;
    const info = db.prepare(`
      INSERT INTO flight_schedule_alerts
        (flightId, kind, previous, suggestion, options, missCount, state, createdAt, updatedAt, resolvedAt)
      VALUES
        (@flightId, @kind, @previous, @suggestion, @options, @missCount, @state, @now, @now, @resolved)
    `).run({
      flightId: alert.flightId,
      kind: alert.kind,
      previous: JSON.stringify(alert.previous),
      suggestion: alert.suggestion ? JSON.stringify(alert.suggestion) : null,
      options: JSON.stringify(alert.options),
      missCount: alert.missCount,
      state: alert.state,
      now,
      resolved,
    });
    return Number(info.lastInsertRowid);
  },

  /** Refreshes a pending alert with the latest check's findings. */
  refresh: (
    id: number,
    patch: Pick<ScheduleAlert, 'kind' | 'suggestion' | 'options' | 'missCount'>
  ): void => {
    db.prepare(`
      UPDATE flight_schedule_alerts
      SET kind = @kind, suggestion = @suggestion, options = @options, missCount = @missCount, updatedAt = @now
      WHERE id = @id AND state = 'pending'
    `).run({
      id,
      kind: patch.kind,
      suggestion: patch.suggestion ? JSON.stringify(patch.suggestion) : null,
      options: JSON.stringify(patch.options),
      missCount: patch.missCount,
      now: new Date().toISOString(),
    });
  },

  /** Accepts a pending alert, recording the flight the user switched to. */
  accept: (id: number, chosen: ScheduleEntry | null): void => {
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE flight_schedule_alerts
      SET state = 'accepted', suggestion = @suggestion, updatedAt = @now, resolvedAt = @now
      WHERE id = @id AND state = 'pending'
    `).run({ id, suggestion: chosen ? JSON.stringify(chosen) : null, now });
  },

  resolve: (id: number, state: Exclude<ScheduleAlertState, 'pending'>): void => {
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE flight_schedule_alerts SET state = ?, updatedAt = ?, resolvedAt = ? WHERE id = ?
    `).run(state, now, now, id);
  },
};
