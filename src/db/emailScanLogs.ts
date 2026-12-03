import db from './index';
import { EmailScanLog, EmailScanLogOutcome } from '../types';

const MAX_SCAN_LOGS = 200;

export const emailScanLogsDb = {
  insert: (entry: {
    accountId?: number | null;
    accountLabel: string;
    messageId?: string | null;
    emailSubject?: string | null;
    emailFrom?: string | null;
    outcome: EmailScanLogOutcome;
    reason: string;
    eventsCount?: number;
    scannedAt?: string;
  }): void => {
    const scannedAt = entry.scannedAt || new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO email_scan_logs (
          accountId, accountLabel, messageId, emailSubject, emailFrom,
          outcome, reason, eventsCount, scannedAt
        ) VALUES (
          @accountId, @accountLabel, @messageId, @emailSubject, @emailFrom,
          @outcome, @reason, @eventsCount, @scannedAt
        )
      `).run({
        accountId: entry.accountId ?? null,
        accountLabel: (entry.accountLabel || 'IMAP').slice(0, 120),
        messageId: entry.messageId ? entry.messageId.slice(0, 255) : null,
        emailSubject: entry.emailSubject ? entry.emailSubject.slice(0, 300) : null,
        emailFrom: entry.emailFrom ? entry.emailFrom.slice(0, 255) : null,
        outcome: entry.outcome,
        reason: (entry.reason || '').slice(0, 500),
        eventsCount: Math.max(0, Math.floor(entry.eventsCount ?? 0)),
        scannedAt,
      });

      const cutoff = db
        .prepare(`
          SELECT scannedAt, id FROM email_scan_logs
          ORDER BY scannedAt DESC, id DESC
          LIMIT 1 OFFSET ?
        `)
        .get(MAX_SCAN_LOGS) as { scannedAt: string; id: number } | undefined;

      if (cutoff) {
        db.prepare(`
          DELETE FROM email_scan_logs
          WHERE scannedAt < ? OR (scannedAt = ? AND id <= ?)
        `).run(cutoff.scannedAt, cutoff.scannedAt, cutoff.id);
      }
    });
    tx();
  },

  listRecent: (limit = 50): EmailScanLog[] => {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    return db
      .prepare('SELECT * FROM email_scan_logs ORDER BY scannedAt DESC, id DESC LIMIT ?')
      .all(safeLimit) as EmailScanLog[];
  },

  clear: (): void => {
    db.prepare('DELETE FROM email_scan_logs').run();
  },
};