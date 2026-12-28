import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initDb } from '@/db/init';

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
vi.mock('../../package.json', () => ({ default: { version: '1.1.19' } }));

const discord = vi.fn();
const smtp = vi.fn();
vi.mock('@/services/notifications/channels/discord', () => ({ sendDiscordWebhook: (...a: unknown[]) => discord(...a) }));
vi.mock('@/services/notifications/channels/smtp', () => ({ sendSmtpEmail: (...a: unknown[]) => smtp(...a) }));

import { releaseSyncDb } from '@/db/releaseSync';
import { settingsDb } from '@/db/settings';
import { getUpdateBannerStatus } from '@/services/githubSync';
import { sendUpdateAlerts } from '@/services/updateAlerts';
import { announcementItemSchema, announcementsFileSchema } from '@/utils/validation';

const notice = (overrides = {}) => ({
  id: 'sec-1',
  active: true,
  severity: 'warning' as const,
  security: true,
  title: 'Update now',
  message: 'Fixes a **serious** problem.',
  maxVersion: '1.1.19',
  ...overrides,
});
const synced = (latestVersion: string, announcements: object[] = []) =>
  releaseSyncDb.saveSyncResult({
    latestVersion,
    announcementsJson: JSON.stringify(announcements),
    lastCheckedAt: new Date().toISOString(),
    lastSyncStatus: 'ok',
  });
const banner = () => getUpdateBannerStatus({ triggerBackgroundRefresh: false });
const emailTitles = () => smtp.mock.calls.map((c) => c[1]);

beforeEach(() => {
  testDb = new Database(':memory:');
  initDb(testDb);
  for (const fn of [discord, smtp]) fn.mockReset().mockResolvedValue({ success: true });
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
  settingsDb.update({ smtpEnabled: 1, smtpHost: 'mail.example', githubSyncEnabled: 1 });
});
afterEach(() => testDb.close());

describe('security notices', () => {
  it('stay after being dismissed, until the app is updated', async () => {
    synced('1.1.20', [notice(), notice({ id: 'old', maxVersion: '1.1.18' })]);
    releaseSyncDb.dismissAnnouncement('sec-1');
    expect((await banner()).announcements.map((a) => a.id)).toEqual(['sec-1']);
  });

  it('can be dismissed when they do not name a version', async () => {
    synced('1.1.20', [notice({ maxVersion: undefined })]);
    releaseSyncDb.dismissAnnouncement('sec-1');
    expect((await banner()).announcements).toEqual([]);
  });

  it('are still valid for older versions, which do not know the security field', () => {
    const olderSchema = z.array(announcementItemSchema.omit({ security: true }));
    expect(olderSchema.safeParse([notice()]).success).toBe(true);
    const file = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../.github/announcements.json'), 'utf8'));
    expect(announcementsFileSchema.safeParse(file).success).toBe(true);
  });
});

describe('update alerts', () => {
  it('sends security notices once and leaves regular updates off by default', async () => {
    synced('1.1.20', [notice()]);
    await sendUpdateAlerts();
    await sendUpdateAlerts();
    expect(emailTitles()).toEqual(['Security update for FlightSentry: Update now']);
    expect(smtp.mock.calls[0][2]).toContain('Fixes a serious problem.');
  });

  it('sends a regular update once per release to channels that chose it', async () => {
    settingsDb.update({ notificationChoices: '{"smtp":{"updates":true}}' });
    synced('1.1.20');
    await sendUpdateAlerts();
    await sendUpdateAlerts();
    synced('1.1.21');
    await sendUpdateAlerts();
    expect(emailTitles()).toEqual(['FlightSentry v1.1.20 is available', 'FlightSentry v1.1.21 is available']);
  });

  it('sends one message per channel when a release fixes a security problem', async () => {
    settingsDb.update({
      discordEnabled: 1,
      discordWebhookUrl: 'https://discord.com/api/webhooks/1/x',
      notificationChoices: '{"smtp":{"updates":true},"discord":{"security":false,"updates":true}}',
    });
    synced('1.1.20', [notice()]);
    await sendUpdateAlerts();
    expect(emailTitles()).toEqual(['Security update for FlightSentry: Update now']);
    expect(discord.mock.calls.map((c) => c[1])).toEqual(['FlightSentry v1.1.20 is available']);
  });

  it('tries again when sending fails, and sends nothing when up to date or when update checks are off', async () => {
    settingsDb.update({ notificationChoices: '{"smtp":{"updates":true}}' });
    synced('1.1.19', [notice({ maxVersion: '1.1.18' })]);
    await sendUpdateAlerts();
    synced('1.1.20', [notice()]);
    settingsDb.update({ githubSyncEnabled: 0 });
    await sendUpdateAlerts();
    expect(smtp).not.toHaveBeenCalled();
    settingsDb.update({ githubSyncEnabled: 1 });
    smtp.mockResolvedValueOnce({ success: false, error: 'down' });
    await sendUpdateAlerts();
    await sendUpdateAlerts();
    expect(smtp).toHaveBeenCalledTimes(2);
  });
});
