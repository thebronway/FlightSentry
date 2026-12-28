import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Settings } from '@/types';
import { initDb } from '@/db/init';
import { schema } from '@/db/schema';
import { ensureDatabaseMigrated } from '@/db/migration';
import { ALERT_TYPES, isAlertChosen, parseNotificationChoices, withAlertChoice, withAllAlertChoices } from '@/utils/notificationChoices';
import { settingsPatchSchema } from '@/utils/validation';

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

const discord = vi.fn(async (..._args: unknown[]) => ({ success: true }));
const smtp = vi.fn(async (..._args: unknown[]) => ({ success: true }));
vi.mock('@/services/notifications/channels/discord', () => ({ sendDiscordWebhook: (...a: unknown[]) => discord(...a) }));
vi.mock('@/services/notifications/channels/smtp', () => ({ sendSmtpEmail: (...a: unknown[]) => smtp(...a) }));

import { importBackupJson } from '@/services/backup';
import { sendNotification } from '@/services/notifications';
import { formatTestAlert } from '@/services/notifications/templates/testAlert';

describe('stored choices', () => {
  it('uses the defaults: everything on except regular updates', () => {
    const settings = { notificationChoices: '{}' };
    expect(isAlertChosen(settings, 'smtp', 'price')).toBe(true);
    expect(isAlertChosen(settings, 'smtp', 'security')).toBe(true);
    expect(isAlertChosen(settings, 'smtp', 'updates')).toBe(false);
  });

  it('changes one channel only, and stores nothing once back at the default', () => {
    const off = withAlertChoice('{}', 'discord', 'price', false);
    expect(isAlertChosen({ notificationChoices: off }, 'discord', 'price')).toBe(false);
    expect(isAlertChosen({ notificationChoices: off }, 'smtp', 'price')).toBe(true);
    expect(withAlertChoice(off, 'discord', 'price', true)).toBe('{}');
  });

  it('turns every alert on or off for one channel only', () => {
    const start = withAlertChoice('{}', 'smtp', 'inbox', false);
    const chosen = (raw: string, channel: 'smtp' | 'slack') =>
      ALERT_TYPES.filter((t) => isAlertChosen({ notificationChoices: raw }, channel, t.key)).length;
    const none = withAllAlertChoices(start, 'slack', false);
    expect(chosen(none, 'slack')).toBe(0);
    expect(chosen(none, 'smtp')).toBe(chosen(start, 'smtp'));
    expect(chosen(withAllAlertChoices(none, 'slack', true), 'slack')).toBe(ALERT_TYPES.length);
  });

  it('ignores invalid input', () => {
    expect(parseNotificationChoices('not json')).toEqual({});
    expect(parseNotificationChoices({ smtp: { price: 'no', other: false }, pager: { price: false } })).toEqual({});
    expect(settingsPatchSchema.parse({ notificationChoices: '{"pager":{"price":false},"smtp":{"inbox":false}}' })).toEqual({
      notificationChoices: '{"smtp":{"inbox":false}}',
    });
  });
});

describe('sending', () => {
  const settings = (choices: object) =>
    ({
      notificationsEnabled: 1,
      discordEnabled: 1,
      discordWebhookUrl: 'https://discord.com/api/webhooks/x',
      smtpEnabled: 1,
      smtpHost: 'mail.example',
      notificationChoices: JSON.stringify(choices),
    }) as unknown as Settings;

  beforeEach(() => {
    discord.mockClear().mockResolvedValue({ success: true });
    smtp.mockClear().mockResolvedValue({ success: true });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('skips channels that turned the alert type off', async () => {
    expect(await sendNotification(settings({ discord: { price: false } }), 'price', formatTestAlert())).toBe(true);
    expect(discord).not.toHaveBeenCalled();
    expect(smtp).toHaveBeenCalledTimes(1);
  });

  it('sends a combined alert once to channels with either type on', async () => {
    const choices = { discord: { backup: false }, smtp: { backup: false, openfarescraper: false } };
    await sendNotification(settings(choices), ['backup', 'openfarescraper'], formatTestAlert());
    expect(discord).toHaveBeenCalledTimes(1);
    expect(smtp).not.toHaveBeenCalled();
  });
});

describe('database and backups', () => {
  let tempDir: string;
  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flightsentry-choices-'));
  });
  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('adds the columns to a v1.1.18 database and keeps the other settings', () => {
    const dbPath = path.join(tempDir, 'flightsentry.db');
    const oldSchema = schema.replace(/,\n    notificationChoices TEXT.*\n    recoveryAlertsEnabled.*\n/, '\n');
    expect(oldSchema).not.toBe(schema);
    const old = new Database(dbPath);
    old.exec(oldSchema);
    old.prepare("INSERT INTO settings (id, smtpEnabled, smtpHost) VALUES (1, 1, 'mail.example')").run();
    old.close();

    expect(ensureDatabaseMigrated(dbPath, { appVersion: '1.1.19' }).status).toBe('migrated');
    const migrated = new Database(dbPath, { readonly: true });
    const row = migrated.prepare('SELECT * FROM settings WHERE id = 1').get();
    migrated.close();
    expect(row).toMatchObject({ smtpEnabled: 1, smtpHost: 'mail.example', notificationChoices: '{}', recoveryAlertsEnabled: 1 });
  });

  it('restores choices from a backup and drops unknown ones', () => {
    testDb = new Database(':memory:');
    initDb(testDb);
    const read = () => testDb.prepare('SELECT notificationChoices, recoveryAlertsEnabled FROM settings').get();
    const summary = importBackupJson({
      format: 'flightsentry-backup',
      settings: { notificationChoices: '{"smtp":{"inbox":false},"pager":{"price":false}}', recoveryAlertsEnabled: 0 },
    });
    expect(summary.warnings).toEqual([]);
    expect(read()).toEqual({ notificationChoices: '{"smtp":{"inbox":false}}', recoveryAlertsEnabled: 0 });
    importBackupJson({ format: 'flightsentry-backup', settings: { notificationChoices: null } });
    expect(read()).toMatchObject({ notificationChoices: '{}' });
    testDb.close();
  });
});
