import db from './index';

/** Remembers which one-time alerts were sent, so restarts and the two processes never repeat them. */
export const alertStateDb = {
  get: <T extends object>(key: string, defaults: T): T => {
    const row = db.prepare('SELECT state FROM alert_state WHERE key = ?').get(key) as
      | { state: string }
      | undefined;
    if (!row) return defaults;
    try {
      return { ...defaults, ...JSON.parse(row.state) };
    } catch {
      return defaults;
    }
  },

  /** Reads, changes and saves the state while holding the write lock. Returns what `change` returns. */
  update: <T extends object, R>(key: string, defaults: T, change: (state: T) => { state: T; result: R }): R =>
    db
      .transaction(() => {
        const { state, result } = change(alertStateDb.get(key, defaults));
        db.prepare(
          `INSERT INTO alert_state (key, state, updatedAt) VALUES (@key, @state, @updatedAt)
           ON CONFLICT(key) DO UPDATE SET state = excluded.state, updatedAt = excluded.updatedAt`
        ).run({ key, state: JSON.stringify(state), updatedAt: new Date().toISOString() });
        return result;
      })
      .immediate(),
};
