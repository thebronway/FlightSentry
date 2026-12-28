import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initDb } from '@/db/init';
import { schema } from '@/db/schema';
import {
  detectSchemaDriftForFile,
  ensureDatabaseMigrated,
  getDatabaseMigrationFailure,
  hasDatabaseMigrationFailure,
  listAutoSnapshots,
  resolveShadowDatabasePath,
} from '@/db/migration';

describe('Shadow-DB Rebuild & Atomic Swap Engine (ensureDatabaseMigrated)', () => {
  let tempDir: string;
  let dbPath: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flightsentry-shadow-mig-'));
    dbPath = path.join(tempDir, 'flightsentry.db');
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('returns fresh_created when database does not exist and up_to_date when schema matches', () => {
    const first = ensureDatabaseMigrated(dbPath, { appVersion: '1.0.36' });
    expect(first.status).toBe('fresh_created');
    expect(first.snapshotFileName).toBeNull();

    const conn = new Database(dbPath);
    conn.pragma('journal_mode = WAL');
    conn.pragma('foreign_keys = ON');
    initDb(conn);
    conn.close();

    const second = ensureDatabaseMigrated(dbPath, { appVersion: '1.0.36' });
    expect(second.status).toBe('up_to_date');
    expect(second.snapshotFileName).toBeNull();
    expect(listAutoSnapshots(dbPath)).toHaveLength(0);
    expect(hasDatabaseMigrationFailure(dbPath)).toBe(false);
  });

  it('migrates legacy schema across all 15 domain & security tables with zero secret decryption, applies defaults, drops retired columns, normalizes CHECK invariants, and preserves sqlite_sequence', () => {
    // Build a legacy database that:
    // - lacks `ignoredItineraries` and `wasBooked` on `flights`, and lacks table-level CHECK constraints
    // - has retired column `legacyAppriseUrl` on `settings` and `retiredCol` on `flights`
    // - lacks `idx_price_history_flight_checked`
    const legacySchema = `
      CREATE TABLE settings (
        id INTEGER PRIMARY KEY,
        serpApiKey TEXT,
        discordWebhookUrl TEXT,
        smtpPass TEXT,
        currency TEXT NOT NULL DEFAULT 'USD',
        timezone TEXT NOT NULL DEFAULT 'UTC',
        maxStoredItineraries INTEGER NOT NULL DEFAULT 12,
        legacyAppriseUrl TEXT
      );
      CREATE TABLE flights (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        searchMode TEXT NOT NULL DEFAULT 'Route',
        origin TEXT,
        destination TEXT,
        departureDate TEXT NOT NULL,
        airline TEXT NOT NULL,
        flightNumber TEXT,
        baselinePrice REAL NOT NULL,
        purchasePrice REAL,
        currentPrice REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'Watching',
        isPaused INTEGER NOT NULL DEFAULT 0,
        isManual INTEGER NOT NULL DEFAULT 0,
        nextCheckAt TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        retiredCol TEXT
      );
      CREATE TABLE price_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flightId INTEGER NOT NULL,
        price REAL NOT NULL,
        status TEXT NOT NULL,
        metadata TEXT,
        sourceUsed TEXT,
        checkedAt TEXT NOT NULL
      );
      CREATE TABLE imap_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        host TEXT NOT NULL,
        port INTEGER NOT NULL DEFAULT 993,
        tls INTEGER NOT NULL DEFAULT 1,
        username TEXT NOT NULL,
        encryptedPassword TEXT NOT NULL,
        folder TEXT NOT NULL DEFAULT 'INBOX',
        enabled INTEGER NOT NULL DEFAULT 1,
        lastUid INTEGER NOT NULL DEFAULT 0,
        uidValidity INTEGER,
        baselineTimestamp TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE email_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        accountId INTEGER,
        accountLabel TEXT NOT NULL,
        eventType TEXT NOT NULL,
        dedupeKey TEXT NOT NULL,
        pnr TEXT,
        airline TEXT,
        flightNumber TEXT,
        origin TEXT,
        destination TEXT,
        departureDate TEXT,
        matchedFlightId INTEGER,
        status TEXT NOT NULL DEFAULT 'pending',
        createdAt TEXT NOT NULL
      );
      CREATE TABLE email_seen_messages (
        messageId TEXT PRIMARY KEY,
        accountId INTEGER,
        processedAt TEXT NOT NULL
      );
      CREATE TABLE email_scan_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        accountId INTEGER,
        accountLabel TEXT NOT NULL,
        outcome TEXT NOT NULL,
        reason TEXT NOT NULL,
        eventsCount INTEGER NOT NULL DEFAULT 0,
        scannedAt TEXT NOT NULL
      );
      CREATE TABLE release_sync_state (
        id INTEGER PRIMARY KEY,
        latestVersion TEXT,
        announcementsJson TEXT NOT NULL DEFAULT '[]',
        lastSyncStatus TEXT NOT NULL DEFAULT 'ok',
        dismissedAnnouncementIds TEXT NOT NULL DEFAULT '[]'
      );
      CREATE TABLE auth_config (
        id INTEGER PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 0,
        username TEXT NOT NULL DEFAULT 'admin',
        passwordHash TEXT,
        passwordSalt TEXT,
        sessionDurationDays INTEGER NOT NULL DEFAULT 30,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE auth_sessions (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        userAgent TEXT,
        ipAddress TEXT,
        createdAt TEXT NOT NULL,
        lastActiveAt TEXT NOT NULL,
        expiresAt TEXT NOT NULL,
        revokedAt TEXT
      );
      CREATE TABLE auth_passkeys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        credentialId TEXT NOT NULL UNIQUE,
        publicKey TEXT NOT NULL,
        counter INTEGER NOT NULL DEFAULT 0,
        transports TEXT,
        deviceType TEXT,
        backedUp INTEGER NOT NULL DEFAULT 0,
        name TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        lastUsedAt TEXT
      );
      CREATE TABLE auth_login_attempts (
        ipAddress TEXT PRIMARY KEY,
        failedCount INTEGER NOT NULL DEFAULT 0,
        lockedUntil TEXT,
        lastAttemptAt TEXT NOT NULL
      );
      CREATE TABLE api_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        keyPrefix TEXT NOT NULL,
        keyHash TEXT NOT NULL UNIQUE,
        scopes TEXT NOT NULL DEFAULT '["read"]',
        expiresAt TEXT,
        lastUsedAt TEXT,
        revokedAt TEXT,
        createdAt TEXT NOT NULL
      );
      CREATE TABLE api_request_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        apiKeyId INTEGER,
        keyPrefix TEXT,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        statusCode INTEGER NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE TABLE datasource_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        route TEXT,
        status TEXT NOT NULL,
        durationMs INTEGER,
        queriedAt TEXT NOT NULL
      );
    `;

    const rawCipherSerp = 'v1:00112233445566778899aabb:00112233445566778899aabbccddeeff:deadbeef01';
    const rawCipherImap = 'v1:aabbccddeeff001122334455:ffeeddccbbaa99887766554433221100:cafebabe99';
    const now = '2026-12-12T18:00:00.000Z';

    const seedConn = new Database(dbPath);
    seedConn.pragma('journal_mode = WAL');
    seedConn.exec(legacySchema);

    // Seed settings with out-of-range maxStoredItineraries (99 -> clamped to 24) and raw ciphertext
    seedConn
      .prepare(`
        INSERT INTO settings (id, serpApiKey, currency, timezone, maxStoredItineraries, legacyAppriseUrl)
        VALUES (1, ?, 'GBP', 'America/New_York', 99, 'http://old-apprise:8000')
      `)
      .run(rawCipherSerp);

    // Seed flight #10: Manual flight that violated new CHECK invariants (isManual=1 with isPaused=0 & non-null nextCheckAt)
    seedConn
      .prepare(`
        INSERT INTO flights (
          id, searchMode, origin, destination, departureDate, airline, flightNumber,
          baselinePrice, purchasePrice, currentPrice, status, isPaused, isManual, nextCheckAt,
          createdAt, updatedAt, retiredCol
        ) VALUES (
          10, 'FlightNumber', 'DCA', 'LAX', '2026-12-28', 'DL', '452',
          340, 340, 315, 'Booked', 0, 1, '2026-12-15T12:00:00.000Z',
          ?, ?, 'legacy-drop-me'
        )
      `)
      .run(now, now);

    seedConn
      .prepare(`
        INSERT INTO price_history (id, flightId, price, status, metadata, sourceUsed, checkedAt)
        VALUES (55, 10, 315, 'Success', '[{"airline":"DL","price":315}]', 'serpapi', ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO imap_accounts (
          id, label, host, port, tls, username, encryptedPassword, folder, enabled, lastUid, baselineTimestamp, createdAt, updatedAt
        ) VALUES (3, 'Fastmail', 'imap.fastmail.com', 993, 1, 'pilot@example.com', ?, 'INBOX', 1, 128, ?, ?, ?)
      `)
      .run(rawCipherImap, now, now, now);

    seedConn
      .prepare(`
        INSERT INTO email_queue (
          id, accountId, accountLabel, eventType, dedupeKey, pnr, airline, flightNumber, origin, destination, departureDate, matchedFlightId, status, createdAt
        ) VALUES (7, 3, 'Fastmail', 'rebook', 'pnr:K9XZ4B', 'K9XZ4B', 'DL', '452', 'DCA', 'LAX', '2026-12-28', 10, 'pending', ?)
      `)
      .run(now);

    seedConn
      .prepare('INSERT INTO email_seen_messages (messageId, accountId, processedAt) VALUES (?, 3, ?)')
      .run('msg-001@airline.com', now);

    seedConn
      .prepare(`
        INSERT INTO email_scan_logs (id, accountId, accountLabel, outcome, reason, eventsCount, scannedAt)
        VALUES (4, 3, 'Fastmail', 'queued', 'Queued 1 flight event', 1, ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO release_sync_state (id, latestVersion, announcementsJson, lastSyncStatus, dismissedAnnouncementIds)
        VALUES (1, '1.0.35', '[]', 'ok', '["ann-1"]')
      `)
      .run();

    seedConn
      .prepare(`
        INSERT INTO auth_config (id, enabled, username, passwordHash, passwordSalt, sessionDurationDays, updatedAt)
        VALUES (1, 1, 'captain', 'scrypt-hash-hex', 'scrypt-salt-hex', 90, ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO auth_sessions (id, username, userAgent, ipAddress, createdAt, lastActiveAt, expiresAt, revokedAt)
        VALUES ('11111111-2222-3333-4444-555555555555', 'captain', 'Mozilla/5.0', '192.168.1.10', ?, ?, '2027-03-01T00:00:00.000Z', NULL)
      `)
      .run(now, now);

    seedConn
      .prepare(`
        INSERT INTO auth_passkeys (id, credentialId, publicKey, counter, transports, deviceType, backedUp, name, createdAt)
        VALUES (2, 'cred-webauthn-xyz', 'base64-pubkey-data', 14, '["internal"]', 'multiDevice', 1, 'MacBook Touch ID', ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO auth_login_attempts (ipAddress, failedCount, lockedUntil, lastAttemptAt)
        VALUES ('192.168.1.99', 2, NULL, ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO api_keys (id, name, keyPrefix, keyHash, scopes, createdAt)
        VALUES (9, 'Home Assistant', 'fss_live_abcdef12', 'sha256-key-hash-001', '["read","write"]', ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO api_request_logs (id, apiKeyId, keyPrefix, method, path, statusCode, createdAt)
        VALUES (12, 9, 'fss_live_abcdef12', 'GET', '/api/v1/flights', 200, ?)
      `)
      .run(now);

    seedConn
      .prepare(`
        INSERT INTO datasource_logs (id, provider, route, status, durationMs, queriedAt)
        VALUES (21, 'serpapi', 'DCA -> LAX', 'Success', 842, ?)
      `)
      .run(now);

    seedConn.close();

    // Ensure ENCRYPTION_SECRET is NOT needed during migration (zero decryption)
    const savedSecret = process.env.ENCRYPTION_SECRET;
    delete process.env.ENCRYPTION_SECRET;

    let result;
    try {
      result = ensureDatabaseMigrated(dbPath, { appVersion: '1.0.36' });
    } finally {
      if (savedSecret !== undefined) {
        process.env.ENCRYPTION_SECRET = savedSecret;
      }
    }

    expect(result.status).toBe('migrated');
    expect(result.snapshotFileName).toMatch(/^flightsentry-pre-v1\.0\.36-/);
    expect(fs.existsSync(resolveShadowDatabasePath(dbPath))).toBe(false);
    expect(hasDatabaseMigrationFailure(dbPath)).toBe(false);

    // Zero drift remains after migration
    const postDrift = detectSchemaDriftForFile(dbPath);
    expect(postDrift.hasDrift).toBe(false);

    // Pre-migration snapshot exists in backups/
    const snapshots = listAutoSnapshots(dbPath);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].fileName).toBe(result.snapshotFileName);

    // Inspect migrated database contents across all 15 tables
    const migratedConn = new Database(dbPath, { readonly: true });
    try {
      const settingsRow = migratedConn.prepare('SELECT * FROM settings WHERE id = 1').get() as Record<
        string,
        unknown
      >;
      expect(settingsRow.currency).toBe('GBP');
      expect(settingsRow.serpApiKey).toBe(rawCipherSerp);
      expect(settingsRow.maxStoredItineraries).toBe(24); // Clamped to CHECK <= 24
      expect(settingsRow.timeFormat).toBe('12h'); // Default applied for new column
      expect(settingsRow.autoOpenHistoryOnAddAutomated).toBe(1);
      expect(settingsRow.autoOpenHistoryOnAddManual).toBe(1);
      expect(settingsRow.defaultPassengers).toBe(1);
      expect(settingsRow.defaultCarryOnBags).toBe(0);
      expect(settingsRow.defaultCheckedBags).toBe(0);
      expect(settingsRow.defaultEstimateStandardWithBag).toBe(1);
      expect(settingsRow.meteredFlexMultiCreditEnabled).toBe(0);
      expect('legacyAppriseUrl' in settingsRow).toBe(false); // Retired column dropped

      const flightRow = migratedConn.prepare('SELECT * FROM flights WHERE id = 10').get() as Record<
        string,
        unknown
      >;
      expect(flightRow.origin).toBe('DCA');
      expect(flightRow.isManual).toBe(1);
      expect(flightRow.isPaused).toBe(1); // Normalized for CHECK (isManual = 0 OR isPaused = 1)
      expect(flightRow.nextCheckAt).toBeNull(); // Normalized for CHECK (paused -> nextCheckAt IS NULL)
      expect(flightRow.wasBooked).toBe(1); // Backfilled from status = 'Booked'
      expect(flightRow.ignoredItineraries).toBe('[]'); // Default applied for new NOT NULL column
      expect(flightRow.passengers).toBe(1);
      expect(flightRow.carryOnBags).toBe(0);
      expect(flightRow.checkedBags).toBe(0);
      expect(flightRow.estimateStandardWithBag).toBe(1);
      expect(flightRow.nonFareExtrasAmount).toBeNull();
      expect(flightRow.tripType).toBe('one_way');
      expect(flightRow.returnDate).toBeNull();
      expect(flightRow.departureFlexDays).toBe(0);
      expect('retiredCol' in flightRow).toBe(false);

      const historyRow = migratedConn.prepare('SELECT * FROM price_history WHERE id = 55').get() as Record<
        string,
        unknown
      >;
      expect(historyRow.flightId).toBe(10);
      expect(historyRow.price).toBe(315);
      expect(historyRow.scraperEngine).toBeNull();

      const imapRow = migratedConn.prepare('SELECT * FROM imap_accounts WHERE id = 3').get() as Record<
        string,
        unknown
      >;
      expect(imapRow.encryptedPassword).toBe(rawCipherImap);
      expect(imapRow.lastUid).toBe(128);

      // The Email Queue table was renamed to inbox_emails in v1.1.15; its rows carry over.
      const inboxEmailRow = migratedConn.prepare('SELECT * FROM inbox_emails WHERE id = 7').get() as Record<
        string,
        unknown
      >;
      expect(
        migratedConn.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'email_queue'").get()
      ).toBeUndefined();
      expect(inboxEmailRow.accountId).toBe(3);
      expect(inboxEmailRow.matchedFlightId).toBe(10);
      expect(inboxEmailRow.operatingPnr).toBeNull();
      expect(inboxEmailRow.legs).toBeNull();
      expect(inboxEmailRow.returnLegs).toBeNull();
      expect(flightRow.operatingPnr).toBeNull();

      expect(
        migratedConn.prepare('SELECT messageId FROM email_seen_messages').get()
      ).toEqual({ messageId: 'msg-001@airline.com' });

      expect(
        (migratedConn.prepare('SELECT id FROM email_scan_logs WHERE id = 4').get() as { id: number }).id
      ).toBe(4);

      expect(
        (migratedConn.prepare('SELECT latestVersion FROM release_sync_state WHERE id = 1').get() as {
          latestVersion: string;
        }).latestVersion
      ).toBe('1.0.35');

      const authCfg = migratedConn.prepare('SELECT * FROM auth_config WHERE id = 1').get() as Record<
        string,
        unknown
      >;
      expect(authCfg.enabled).toBe(1);
      expect(authCfg.username).toBe('captain');
      expect(authCfg.passwordHash).toBe('scrypt-hash-hex');

      const sess = migratedConn
        .prepare("SELECT * FROM auth_sessions WHERE id = '11111111-2222-3333-4444-555555555555'")
        .get() as Record<string, unknown>;
      expect(sess.username).toBe('captain');

      const passkey = migratedConn.prepare('SELECT * FROM auth_passkeys WHERE id = 2').get() as Record<
        string,
        unknown
      >;
      expect(passkey.credentialId).toBe('cred-webauthn-xyz');
      expect(passkey.counter).toBe(14);

      const loginAttempt = migratedConn
        .prepare("SELECT failedCount FROM auth_login_attempts WHERE ipAddress = '192.168.1.99'")
        .get() as { failedCount: number };
      expect(loginAttempt.failedCount).toBe(2);

      const apiKey = migratedConn.prepare('SELECT * FROM api_keys WHERE id = 9').get() as Record<
        string,
        unknown
      >;
      expect(apiKey.keyHash).toBe('sha256-key-hash-001');

      const reqLog = migratedConn
        .prepare('SELECT apiKeyId, statusCode FROM api_request_logs WHERE id = 12')
        .get() as { apiKeyId: number; statusCode: number };
      expect(reqLog).toEqual({ apiKeyId: 9, statusCode: 200 });

      const dsLog = migratedConn
        .prepare('SELECT provider, durationMs FROM datasource_logs WHERE id = 21')
        .get() as { provider: string; durationMs: number };
      expect(dsLog).toEqual({ provider: 'serpapi', durationMs: 842 });

      // Verify sqlite_sequence preserved MAX(id) so next flight ID will be > 10
      const seqRow = migratedConn
        .prepare("SELECT seq FROM sqlite_sequence WHERE name = 'flights'")
        .get() as { seq: number };
      expect(seqRow.seq).toBe(10);
    } finally {
      migratedConn.close();
    }
  });

  it('aborts safely, discards .migrating.db, leaves original database untouched, and records recovery state when verification fails', () => {
    // Create a database missing an index so drift is detected
    const conn = new Database(dbPath);
    conn.exec(schema);
    conn.exec('DROP INDEX idx_price_history_flight_checked;');
    conn
      .prepare("INSERT INTO settings (id, currency, timezone) VALUES (1, 'CAD', 'UTC')")
      .run();
    conn.close();

    // Inject a foreign key violation in `.migrating.db` right before verification
    const result = ensureDatabaseMigrated(dbPath, {
      appVersion: '1.0.36',
      beforeVerifyHook: (shadowDbPath) => {
        const corruptConn = new Database(shadowDbPath);
        corruptConn.pragma('foreign_keys = OFF');
        corruptConn
          .prepare(
            "INSERT INTO price_history (flightId, price, status, checkedAt) VALUES (99999, 100, 'Success', '2026-12-12T00:00:00.000Z')"
          )
          .run();
        corruptConn.close();
      },
    });

    expect(result.status).toBe('failed_recovered');
    expect(result.errorMessage).toMatch(/foreign_key_check failed/i);
    expect(result.snapshotFileName).toMatch(/^flightsentry-pre-v1\.0\.36-/);

    // .migrating.db was discarded cleanly
    expect(fs.existsSync(resolveShadowDatabasePath(dbPath))).toBe(false);

    // Original flightsentry.db is untouched (still has CAD currency and missing index)
    const origConn = new Database(dbPath, { readonly: true });
    const row = origConn.prepare('SELECT currency FROM settings WHERE id = 1').get() as {
      currency: string;
    };
    const idx = origConn
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_price_history_flight_checked'"
      )
      .get();
    origConn.close();

    expect(row.currency).toBe('CAD');
    expect(idx).toBeUndefined();

    // Recovery marker recorded with 0600 permissions
    expect(hasDatabaseMigrationFailure(dbPath)).toBe(true);
    const failureRecord = getDatabaseMigrationFailure(dbPath);
    expect(failureRecord).toMatchObject({
      targetVersion: '1.0.36',
      snapshotFileName: result.snapshotFileName,
    });
    expect(failureRecord?.reason).toMatch(/foreign_key_check failed/i);

    // Subsequent normal migration (once issue is fixed) succeeds and clears the failure marker
    const recovered = ensureDatabaseMigrated(dbPath, { appVersion: '1.0.36' });
    expect(recovered.status).toBe('migrated');
    expect(hasDatabaseMigrationFailure(dbPath)).toBe(false);
    expect(detectSchemaDriftForFile(dbPath).hasDrift).toBe(false);
  });
});