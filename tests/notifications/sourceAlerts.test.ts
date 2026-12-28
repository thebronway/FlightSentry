import Database from 'better-sqlite3';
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

const discord = vi.fn();
const smtp = vi.fn();
vi.mock('@/services/notifications/channels/discord', () => ({ sendDiscordWebhook: (...a: unknown[]) => discord(...a) }));
vi.mock('@/services/notifications/channels/smtp', () => ({
  sendSmtpEmail: (_settings: unknown, ...a: unknown[]) => smtp(...a),
}));

const health = vi.fn();
vi.mock('@/services/ssrfDnsGuard', () => ({ pinnedFetch: () => health() }));

import { settingsDb } from '@/db/settings';
import { checkMainSourceHealth, recordCheckSource } from '@/services/sourceAlerts';
import { classifyScraperHealth } from '@/services/sourceAlerts/observe';

const engine = (state = 'ready', consecutiveErrors = 0) => ({
  state,
  circuitBreakerActive: state === 'cooldown',
  rateLimited: state === 'rate_limited',
  statusReason: state === 'ready' ? null : `${state} reason`,
  retryAfter: null,
  consecutiveErrors,
  degraded: false,
  usage: { hourlyUsed: 0, hourlyLimit: 10, dailyUsed: 0, dailyLimit: 10 },
});
const body = (google = engine(), kayak = engine(), extra = {}) =>
  ({ status: 'ok', state: 'ready', version: '0.7.16', paused: false, routingMode: 'both', engines: { google, kayak }, statusReason: null, retryAfter: null, ...extra }) as any;

const respond = (payload: unknown, status = 200) => health.mockImplementation(async () => new Response(JSON.stringify(payload), { status }));
const goOffline = () => health.mockImplementation(async () => { throw new Error('connect ECONNREFUSED'); });
const blocked = () => respond(body(engine('cooldown'), engine('cooldown')));

let clock: number;
const tick = async (times = 1, minutes = 5) => {
  for (let i = 0; i < times; i++) {
    clock += minutes * 60_000;
    await checkMainSourceHealth(new Date(clock));
  }
};
const check = (source: 'openfarescraper' | 'serpapi', failure?: { status: any; reason: string }) =>
  recordCheckSource({ price: 100, status: 'Success', sourceUsed: source, mainSourceFailure: failure }, new Date(clock));
const titles = (channel = smtp) => channel.mock.calls.map((c) => c[channel === smtp ? 0 : 1]);
const failed = { status: 'Error', reason: 'Search failed' };
const limited = { status: 'RateLimited', reason: 'Hourly limit reached' };

beforeEach(() => {
  testDb = new Database(':memory:');
  initDb(testDb);
  clock = Date.parse('2027-01-01T00:00:00Z');
  for (const fn of [discord, smtp]) fn.mockReset().mockResolvedValue({ success: true });
  health.mockReset();
  respond(body());
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
  settingsDb.update({
    openfareScraperEnabled: 1,
    openfareScraperUrl: 'http://ofs.example:4001',
    openfareScraperApiKey: 'key',
    serpApiEnabled: 1,
    serpApiKey: 'serp',
    smtpEnabled: 1,
    smtpHost: 'mail.example',
    globalPause: 0,
  });
});
afterEach(() => testDb.close());

describe('reading health', () => {
  it('reports a block only when every usable engine is blocked', () => {
    expect(classifyScraperHealth(body(engine('cooldown'), engine('cooldown')))).toMatchObject({ kind: 'blocked' });
    expect(classifyScraperHealth(body(engine('cooldown'), engine())).status).toBe('ok');
    expect(classifyScraperHealth(body(engine('cooldown'), engine(), { routingMode: 'google_only' }))).toMatchObject({ kind: 'blocked' });
    expect(classifyScraperHealth(body(engine('paused'), engine('paused')))).toMatchObject({ kind: 'blocked' });
  });

  it('does not treat limits or a pause as a problem', () => {
    expect(classifyScraperHealth(body(engine('rate_limited'), engine('rate_limited'))).status).toBe('ok');
    expect(classifyScraperHealth(body(engine('paused'), engine('paused'), { paused: true })).status).toBe('ok');
  });
});

describe('OpenFareScraper problems', () => {
  it('alerts once after three failed checks, then once when it recovers', async () => {
    goOffline();
    await tick(2);
    expect(smtp).not.toHaveBeenCalled();
    await tick(10);
    expect(titles()).toEqual(['OpenFareScraper cannot be reached']);
    expect(smtp.mock.calls[0][1]).toContain('Price checks will use SerpAPI');
    respond(body());
    await tick(1);
    expect(smtp).toHaveBeenCalledTimes(1);
    await tick(5);
    expect(titles()).toEqual(['OpenFareScraper cannot be reached', 'OpenFareScraper is working again']);
  });

  it('names a rejected API key', async () => {
    respond({ error: 'Unauthorized' }, 401);
    await tick(3);
    expect(titles()).toEqual(['OpenFareScraper does not accept the API key']);
  });

  it('stays quiet for a short cooldown and alerts after 30 minutes', async () => {
    blocked();
    await tick(4);
    respond(body());
    await tick(3);
    expect(smtp).not.toHaveBeenCalled();
    blocked();
    await tick(6);
    expect(smtp).not.toHaveBeenCalled();
    await tick(1);
    expect(titles()).toEqual(['OpenFareScraper is blocked from searching']);
  });

  it('keeps counting when a cooldown ends and the engine is blocked again', async () => {
    for (let round = 0; round < 3; round++) {
      blocked();
      await tick(3);
      respond(body());
      await tick(1);
    }
    expect(smtp).not.toHaveBeenCalledWith('OpenFareScraper is working again', expect.anything(), expect.anything());
    expect(titles()).toEqual(['OpenFareScraper is blocked from searching']);
  });

  it('does not call it recovered while its latest searches fail', async () => {
    blocked();
    await tick(7);
    respond(body(engine('ready', 3), engine('ready', 3)));
    await tick(10);
    expect(smtp).toHaveBeenCalledTimes(1);
    await check('openfarescraper');
    expect(titles()[1]).toBe('OpenFareScraper is working again');
  });

  it('tries again when sending fails', async () => {
    goOffline();
    smtp.mockResolvedValue({ success: false, error: 'mail server down' });
    await tick(3);
    smtp.mockClear().mockResolvedValue({ success: true });
    await tick(3);
    expect(smtp).toHaveBeenCalledTimes(1);
  });

  it('does nothing while FlightSentry or OpenFareScraper is paused, and sends no recovery when turned off', async () => {
    settingsDb.update({ globalPause: 1 });
    goOffline();
    await tick(5);
    expect(health).not.toHaveBeenCalled();
    settingsDb.update({ globalPause: 0, recoveryAlertsEnabled: 0 });
    await tick(3);
    respond(body());
    await tick(5);
    expect(titles()).toEqual(['OpenFareScraper cannot be reached']);
  });

  it('starts counting again after a long gap', async () => {
    goOffline();
    await tick(2);
    await tick(1, 120);
    expect(smtp).not.toHaveBeenCalled();
  });
});

describe('backup sources', () => {
  it('ignores one failed search and alerts on the second in a row', async () => {
    await check('serpapi', failed);
    await check('openfarescraper');
    await check('serpapi', failed);
    expect(smtp).not.toHaveBeenCalled();
    await check('serpapi', failed);
    await check('serpapi', failed);
    expect(titles()).toEqual(['Price checks are using SerpAPI']);
    expect(smtp.mock.calls[0][1]).toContain('**Credits left:** 100 of 100');
  });

  it('alerts straight away at a limit, but at most once a day', async () => {
    await check('serpapi', limited);
    await check('openfarescraper');
    await check('serpapi', limited);
    await check('openfarescraper');
    expect(titles()).toEqual(['Price checks are using SerpAPI', 'OpenFareScraper is working again']);
    clock += 25 * 3_600_000;
    await check('serpapi', limited);
    expect(smtp).toHaveBeenCalledTimes(3);
  });

  it('reports a pause, but not when OpenFareScraper is not set up', async () => {
    settingsDb.update({ openfareScraperEnabled: 0 });
    await check('serpapi');
    await check('serpapi');
    expect(smtp).not.toHaveBeenCalled();
    settingsDb.update({ openfareScraperEnabled: 1, openfareScraperPaused: 1 });
    await check('serpapi');
    expect(smtp.mock.calls[0][1]).toContain('OpenFareScraper is paused in FlightSentry.');
  });

  it('alerts once per quota period when 20% of the credits are left', async () => {
    settingsDb.update({ openfareScraperEnabled: 0, serpApiResetDate: '2027-02-01' });
    settingsDb.adjustProviderUsage('serpapi', 'set', 79);
    await check('serpapi');
    expect(smtp).not.toHaveBeenCalled();
    settingsDb.adjustProviderUsage('serpapi', 'set', 80);
    await check('serpapi');
    await check('serpapi');
    expect(titles()).toEqual(['SerpAPI credits are low']);
    settingsDb.update({ serpApiResetDate: '2027-03-01' });
    await check('serpapi');
    expect(smtp).toHaveBeenCalledTimes(2);
  });

  it('alerts again when the credits run out, once', async () => {
    settingsDb.update({ openfareScraperEnabled: 0 });
    settingsDb.adjustProviderUsage('serpapi', 'set', 90);
    await check('serpapi');
    settingsDb.adjustProviderUsage('serpapi', 'set', 100);
    smtp.mockResolvedValueOnce({ success: false, error: 'down' });
    await check('serpapi');
    await check('serpapi');
    await check('serpapi');
    settingsDb.adjustProviderUsage('serpapi', 'set', 95);
    await check('serpapi');
    expect(titles()).toEqual([
      'SerpAPI credits are low',
      'SerpAPI has no credits left',
      'SerpAPI has no credits left',
    ]);
  });
});

describe('one alert for one cause', () => {
  it('does not send a backup alert after a problem alert that mentioned the backup', async () => {
    goOffline();
    await tick(3);
    await check('serpapi', failed);
    await check('serpapi', failed);
    expect(titles()).toEqual(['OpenFareScraper cannot be reached']);
    respond(body());
    await check('openfarescraper');
    await tick(3);
    expect(titles()).toEqual(['OpenFareScraper cannot be reached', 'OpenFareScraper is working again']);
  });

  it('after a backup alert, sends the problem only to channels that did not get it', async () => {
    settingsDb.update({
      discordEnabled: 1,
      discordWebhookUrl: 'https://discord.com/api/webhooks/1/x',
      notificationChoices: JSON.stringify({ discord: { backup: false } }),
    });
    blocked();
    await tick(1);
    await check('serpapi', limited);
    await tick(8);
    expect(titles()).toEqual(['Price checks are using SerpAPI']);
    expect(titles(discord)).toEqual(['OpenFareScraper is blocked from searching']);
    respond(body());
    await tick(3);
    expect(titles()).toEqual(['Price checks are using SerpAPI', 'OpenFareScraper is working again']);
    expect(titles(discord)[1]).toBe('OpenFareScraper is working again');
  });
});
