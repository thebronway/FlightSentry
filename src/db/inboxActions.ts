import db from './index';
import type { InboxAction, InboxActionDetails } from '../types';

type InboxActionRow = Omit<InboxAction, 'details'> & { details: string };

const toAction = (row: InboxActionRow): InboxAction => ({ ...row, details: JSON.parse(row.details) });

export const emptyInboxActionDetails = (): InboxActionDetails => ({
  emails: [],
  scheduleChanges: [],
  flightChanges: {},
  historyIds: [],
});

/** What was done with each handled Inbox item. Rows go when their flight, email or schedule change is deleted. */
export const inboxActionsDb = {
  insert: (action: Omit<InboxAction, 'id' | 'handledAt'>): number => {
    const info = db.prepare(`
      INSERT INTO inbox_actions (action, flightId, emailId, scheduleChangeId, details, handledAt)
      VALUES (@action, @flightId, @emailId, @scheduleChangeId, @details, @handledAt)
    `).run({ ...action, details: JSON.stringify(action.details), handledAt: new Date().toISOString() });
    return Number(info.lastInsertRowid);
  },

  getById: (id: number): InboxAction | null => {
    const row = db.prepare('SELECT * FROM inbox_actions WHERE id = ?').get(id) as InboxActionRow | undefined;
    return row ? toAction(row) : null;
  },

  getSince: (since: string): InboxAction[] => {
    const rows = db
      .prepare('SELECT * FROM inbox_actions WHERE handledAt >= ? ORDER BY handledAt DESC, id DESC')
      .all(since) as InboxActionRow[];
    return rows.map(toAction);
  },

  delete: (id: number): void => {
    db.prepare('DELETE FROM inbox_actions WHERE id = ?').run(id);
  },

  pruneBefore: (cutoff: string): number =>
    db.prepare('DELETE FROM inbox_actions WHERE handledAt < ?').run(cutoff).changes,
};
