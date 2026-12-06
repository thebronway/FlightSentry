import fs from 'fs';
import Database from 'better-sqlite3';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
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

import { settingsDb } from '@/db/settings';
import { imapAccountsDb } from '@/db/imapAccounts';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { decryptSecret, encryptSecret, isEncryptedPayload } from '@/services/crypto';
import { createSqliteSnapshotFile, exportBackupJson, importBackupJson } from '@/services/backup';

describe('backup service: exportBackupJson, importBackupJson & createSqliteSnapshotFile', () => {
  beforeAll(() => {
    process.env.ENCRYPTION_SECRET = 'vitest-backup-encryption-secret-32-chars';
  });

  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');
    initDb(testDb);
  });

  afterEach(() => {
    testDb.close();
  });

  it('exports scoped JSON with plaintext secrets when requested and omits secrets when unchecked', () => {
    settingsDb.update({
      currency: 'EUR',
      serpApiKey: 'serp-secret-123',
      discordWebhookUrl: 'https://discord.com/api/webhooks/111/tok',
      smtpPass: 'smtp-pass-456',
    });

    imapAccountsDb.create({
      label: 'Personal Mail',
      host: 'imap.fastmail.com',
      port: 993,
      tls: 1,
      username: 'user@example.com',
      encryptedPassword: encryptSecret('imap-secret-789'),
      folder: 'INBOX',
      enabled: 1,
      lastUid: 42,
      uidValidity: 1001,
      baselineTimestamp: '2026-12-01T00:00:00.000Z',
    });

    const flightId = flightDb.create({
      searchMode: 'FlightNumber',
      origin: 'DCA',
      destination: 'LAX',
      departureDate: '2026-12-20',
      airline: 'DL',
      flightNumber: '452',
      fareTier: 'Standard',
      cabinClass: 'economy',
      baselinePrice: 320,
      currentPrice: 295,
      disableNotifications: 0,
      nextCheckAt: '2026-12-10T12:00:00.000Z',
      status: 'Watching',
      isPaused: 0,
      noRedeye: 0,
      priceTrackingDirection: 'drop',
      monitorRouteAlternatives: 0,
      isManual: 0,
    });
    historyDb.insert(flightId, 295, 'Success', {
      airline: 'DL',
      flightNumber: '452',
      sourceUsed: 'serpapi',
    });

    // Full export including secrets
    const full = exportBackupJson({ settings: true, secrets: true, flights: true });
    expect(full.format).toBe('flightsentry-backup');
    expect(full.settings?.currency).toBe('EUR');
    expect(full.settings?.serpApiKey).toBe('serp-secret-123');
    expect(full.settings?.discordWebhookUrl).toBe('https://discord.com/api/webhooks/111/tok');
    expect(full.settings?.smtpPass).toBe('smtp-pass-456');
    expect(full.imapAccounts).toHaveLength(1);
    expect(full.imapAccounts?.[0].password).toBe('imap-secret-789');
    expect(full.flights).toHaveLength(1);
    expect(full.priceHistory).toHaveLength(1);

    // Export without secrets or flights
    const settingsOnly = exportBackupJson({ settings: true, secrets: false, flights: false });
    expect(settingsOnly.settings?.currency).toBe('EUR');
    expect(settingsOnly.settings?.serpApiKey).toBeUndefined();
    expect(settingsOnly.settings?.smtpPass).toBeUndefined();
    expect(settingsOnly.imapAccounts?.[0].password).toBeUndefined();
    expect(settingsOnly.flights).toBeUndefined();
    expect(settingsOnly.priceHistory).toBeUndefined();
  });

  it('imports legacy backups leniently, strips unknown keys, re-encrypts secrets, and remaps flight history', () => {
    const legacyBackup = {
      format: 'flightsentry-backup',
      schemaVersion: 1,
      appVersion: '0.9.0',
      exportedAt: '2026-06-01T00:00:00.000Z',
      scopes: { settings: true, secrets: true, flights: true },
      settings: {
        currency: 'GBP',
        serpApiKey: 'restored-serp-key',
        openfareScraperUrl: 'http://openfarescraper:4001/',
        // Retired legacy columns that no longer exist in schema.ts
        fliEnabled: 1,
        appriseUrl: 'http://legacy-apprise:8000',
        // Unsafe SSRF URL that should be skipped with a warning
        genericWebhookUrl: 'http://127.0.0.1:4000/internal',
      },
      imapAccounts: [
        {
          label: 'Work Inbox',
          host: 'imap.gmail.com',
          port: 993,
          tls: 1,
          username: 'work@example.com',
          password: 'restored-imap-password',
          folder: 'INBOX',
          legacyExtraField: 'ignored',
        },
        {
          label: 'Blocked SSRF IMAP',
          host: '169.254.169.254',
          port: 993,
          tls: 1,
          username: 'bad@example.com',
          password: 'bad',
        },
      ],
      flights: [
        {
          id: 999,
          searchMode: 'Route',
          origin: 'JFK',
          destination: 'LHR',
          departureDate: '2027-01-15',
          airline: 'ALL',
          fareTier: 'Standard',
          cabinClass: 'economy',
          baselinePrice: 550,
          currentPrice: 510,
          status: 'Booked',
          isPaused: 0,
          isManual: 0,
          retiredFlightColumn: 'should-be-stripped',
        },
      ],
      priceHistory: [
        {
          id: 500,
          flightId: 999,
          price: 510,
          status: 'Success',
          checkedAt: '2026-12-01T10:00:00.000Z',
          retiredHistoryColumn: true,
        },
      ],
    };

    const summary = importBackupJson(legacyBackup);
    expect(summary.settingsUpdated).toBe(true);
    expect(summary.secretsImported).toBe(2); // serpApiKey + Work Inbox IMAP password
    expect(summary.imapAccountsImported).toBe(1);
    expect(summary.flightsImported).toBe(1);
    expect(summary.priceHistoryImported).toBe(1);
    expect(summary.strippedUnknownFields).toBeGreaterThanOrEqual(5);
    expect(summary.warnings.length).toBe(2); // genericWebhookUrl + Blocked SSRF IMAP

    // Verify settings encrypted at rest in raw SQLite row and decrypted via settingsDb.get()
    const rawSettingsRow = testDb
      .prepare('SELECT currency, serpApiKey, openfareScraperUrl, genericWebhookUrl FROM settings WHERE id = 1')
      .get() as {
      currency: string;
      serpApiKey: string;
      openfareScraperUrl: string;
      genericWebhookUrl: string | null;
    };
    expect(rawSettingsRow.currency).toBe('GBP');
    expect(isEncryptedPayload(rawSettingsRow.serpApiKey)).toBe(true);
    expect(rawSettingsRow.openfareScraperUrl).toBe('http://openfarescraper:4001');
    expect(rawSettingsRow.genericWebhookUrl).toBeNull();
    expect(settingsDb.get().serpApiKey).toBe('restored-serp-key');

    // Verify IMAP password re-encrypted at rest
    const accounts = imapAccountsDb.getAll();
    expect(accounts).toHaveLength(1);
    expect(isEncryptedPayload(accounts[0].encryptedPassword)).toBe(true);
    expect(decryptSecret(accounts[0].encryptedPassword)).toBe('restored-imap-password');

    // Verify flights & remapped price_history
    const flights = flightDb.getAll();
    expect(flights).toHaveLength(1);
    expect(flights[0].origin).toBe('JFK');
    expect(flights[0].wasBooked).toBe(1);

    const history = historyDb.getByFlightId(flights[0].id);
    expect(history).toHaveLength(1);
    expect(history[0].price).toBe(510);
  });

  it('creates a valid binary SQLite snapshot via VACUUM INTO and cleans up temp file', () => {
    settingsDb.update({ currency: 'CAD' });

    const { filePath, cleanup } = createSqliteSnapshotFile();
    try {
      expect(fs.existsSync(filePath)).toBe(true);
      const snapshotDb = new Database(filePath, { readonly: true });
      const row = snapshotDb
        .prepare('SELECT currency FROM settings WHERE id = 1')
        .get() as { currency: string };
      expect(row.currency).toBe('CAD');
      snapshotDb.close();
    } finally {
      cleanup();
    }

    expect(fs.existsSync(filePath)).toBe(false);
  });
});