export const schema = `
CREATE TABLE IF NOT EXISTS flights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    searchMode TEXT NOT NULL DEFAULT 'Route',
    origin TEXT,
    destination TEXT,
    departureDate TEXT NOT NULL,
    departureTime TEXT,
    arrivalTime TEXT,
    arrivalDayOffset INTEGER,
    airline TEXT NOT NULL,
    bookingAirline TEXT,
    flightNumber TEXT,
    legs TEXT,
    includedAirlines TEXT,
    excludedAirlines TEXT,
    pnr TEXT,
    fareTier TEXT NOT NULL DEFAULT 'Standard',
    cabinClass TEXT NOT NULL DEFAULT 'economy',
    baselinePrice REAL NOT NULL,
    purchasePrice REAL,
    originalPurchasePrice REAL,
    targetPrice REAL,
    currentPrice REAL NOT NULL,
    minDropDollar REAL,
    minDropPercent REAL,
    notes TEXT,
    scheduleOverride TEXT,
    disableNotifications INTEGER NOT NULL DEFAULT 0,
    nextCheckAt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Watching',
    earliestDeparture TEXT,
    latestDeparture TEXT,
    noRedeye INTEGER NOT NULL DEFAULT 0,
    priceTrackingDirection TEXT NOT NULL DEFAULT 'drop',
    minIncreaseDollar REAL,
    minIncreasePercent REAL,
    maxStops INTEGER,
    currency TEXT,
    taxesAmount REAL,
    taxesCurrency TEXT,
    monitorRouteAlternatives INTEGER NOT NULL DEFAULT 0,
    bookingDate TEXT,
    isManual INTEGER NOT NULL DEFAULT 0,
    maxLayoverMinutes INTEGER,
    excludedConnectingAirports TEXT,
    maxTotalDurationMinutes INTEGER,
    includedAlliances TEXT,
    excludedAlliances TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS price_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    flightId INTEGER NOT NULL,
    price REAL NOT NULL,
    status TEXT NOT NULL,
    airline TEXT,
    flightNumber TEXT,
    metadata TEXT,
    sourceUsed TEXT,
    checkedAt TEXT NOT NULL,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_price_history_flight_status_checked
    ON price_history(flightId, status, checkedAt DESC);

CREATE TABLE IF NOT EXISTS datasource_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL,
    route TEXT,
    flightNumber TEXT,
    departureDate TEXT,
    status TEXT NOT NULL,
    statusCode INTEGER,
    errorMessage TEXT,
    durationMs INTEGER,
    queriedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    serpApiKey TEXT,
    searchApiKey TEXT,
    dataSourceStrategy TEXT NOT NULL DEFAULT 'serpapi,searchapi,openfarescraper',
    notificationsEnabled INTEGER NOT NULL DEFAULT 1,
    appriseUrl TEXT,
    smtpHost TEXT,
    smtpPort INTEGER,
    smtpUser TEXT,
    smtpPass TEXT,
    smtpFrom TEXT,
    smtpTo TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    circuitBreakerUntil TEXT,
    scheduleFarOut INTEGER NOT NULL DEFAULT 48,
    scheduleStandard INTEGER NOT NULL DEFAULT 24,
    scheduleFinalStretch INTEGER NOT NULL DEFAULT 12,
    checkStartTime TEXT NOT NULL DEFAULT '06:00',
    operatingHoursStart INTEGER DEFAULT 7,
    operatingHoursEnd INTEGER DEFAULT 23,
    minDropDollar REAL NOT NULL DEFAULT 15.0,
    minDropPercent REAL NOT NULL DEFAULT 5.0,
    currency TEXT NOT NULL DEFAULT 'USD',
    minIncreaseDollar REAL NOT NULL DEFAULT 50.0,
    minIncreasePercent REAL NOT NULL DEFAULT 10.0,
    fallbackStrategyMode TEXT NOT NULL DEFAULT 'sequential-query',
    roundRobinIndex INTEGER NOT NULL DEFAULT 0,
    serpApiEnabled INTEGER NOT NULL DEFAULT 0,
    searchApiEnabled INTEGER NOT NULL DEFAULT 0,
    openfareScraperEnabled INTEGER NOT NULL DEFAULT 0,
    openfareScraperPrioritizeFirst INTEGER NOT NULL DEFAULT 1,
    openfareScraperUrl TEXT,
    openfareScraperApiKey TEXT,
    fliEnabled INTEGER NOT NULL DEFAULT 0,
    serpApiQuota INTEGER NOT NULL DEFAULT 100,
    searchApiQuota INTEGER NOT NULL DEFAULT 100,
    serpApiQuotaMode TEXT NOT NULL DEFAULT 'monthly',
    searchApiQuotaMode TEXT NOT NULL DEFAULT 'monthly',
    serpApiUsed INTEGER NOT NULL DEFAULT 0,
    searchApiUsed INTEGER NOT NULL DEFAULT 0,
    openfareScraperUsed INTEGER NOT NULL DEFAULT 0,
    serpApiResetDate TEXT,
    searchApiResetDate TEXT,
    serpApiPaused INTEGER NOT NULL DEFAULT 0,
    searchApiPaused INTEGER NOT NULL DEFAULT 0,
    openfareScraperPaused INTEGER NOT NULL DEFAULT 0,
    fliPaused INTEGER NOT NULL DEFAULT 0,
    discordEnabled INTEGER NOT NULL DEFAULT 0,
    discordWebhookUrl TEXT,
    slackEnabled INTEGER NOT NULL DEFAULT 0,
    slackWebhookUrl TEXT,
    genericWebhookEnabled INTEGER NOT NULL DEFAULT 0,
    genericWebhookUrl TEXT,
    smtpEnabled INTEGER NOT NULL DEFAULT 0,
    quotaResetDate TEXT NOT NULL,
    quotaResetDay INTEGER NOT NULL DEFAULT 1,
    serpApiResetDay INTEGER DEFAULT 1,
    searchApiResetDay INTEGER DEFAULT 1,
    pointsCurrencies TEXT NOT NULL DEFAULT '[]',
    globalPause INTEGER NOT NULL DEFAULT 0,
    defaultCabinClass TEXT NOT NULL DEFAULT 'economy',
    defaultFareTier TEXT NOT NULL DEFAULT 'Standard',
    defaultNoRedeye INTEGER NOT NULL DEFAULT 0,
    defaultMaxStops INTEGER,
    defaultIncludedAirlines TEXT,
    defaultExcludedAirlines TEXT,
    maxStoredItineraries INTEGER NOT NULL DEFAULT 12,
    carrierDiversityEnabled INTEGER NOT NULL DEFAULT 1,
    defaultMaxLayoverMinutes INTEGER,
    defaultExcludedConnectingAirports TEXT,
    defaultMaxTotalDurationMinutes INTEGER,
    githubSyncEnabled INTEGER NOT NULL DEFAULT 1,
    pastFlightRetentionDays INTEGER,
    emailScannerEnabled INTEGER NOT NULL DEFAULT 0,
    emailScannerPollIntervalMinutes INTEGER NOT NULL DEFAULT 15,
    emailScannerNotifyEnabled INTEGER NOT NULL DEFAULT 1,
    appBaseUrl TEXT,
    onboardingCompleted INTEGER NOT NULL DEFAULT 0,
    timeFormat TEXT NOT NULL DEFAULT '12h'
);

CREATE TABLE IF NOT EXISTS imap_accounts (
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
    lastCheckedAt TEXT,
    lastError TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    accountId INTEGER,
    accountLabel TEXT NOT NULL,
    messageId TEXT,
    emailSubject TEXT,
    emailFrom TEXT,
    emailDate TEXT,
    eventType TEXT NOT NULL,
    dedupeKey TEXT NOT NULL,
    pnr TEXT,
    airline TEXT,
    flightNumber TEXT,
    origin TEXT,
    destination TEXT,
    departureDate TEXT,
    departureTime TEXT,
    arrivalTime TEXT,
    cabinClass TEXT,
    fareTier TEXT,
    price REAL,
    currency TEXT,
    isPoints INTEGER NOT NULL DEFAULT 0,
    taxesAmount REAL,
    taxesCurrency TEXT,
    transactionDate TEXT,
    matchedFlightId INTEGER,
    confidence TEXT NOT NULL DEFAULT 'medium',
    parserSource TEXT NOT NULL DEFAULT 'heuristic',
    status TEXT NOT NULL DEFAULT 'pending',
    createdAt TEXT NOT NULL,
    resolvedAt TEXT,
    FOREIGN KEY (accountId) REFERENCES imap_accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (matchedFlightId) REFERENCES flights(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_email_queue_status_created
    ON email_queue(status, createdAt DESC);

CREATE INDEX IF NOT EXISTS idx_email_queue_dedupe
    ON email_queue(dedupeKey, status);

CREATE TABLE IF NOT EXISTS email_seen_messages (
    messageId TEXT PRIMARY KEY,
    accountId INTEGER,
    processedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_scan_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    accountId INTEGER,
    accountLabel TEXT NOT NULL,
    messageId TEXT,
    emailSubject TEXT,
    emailFrom TEXT,
    outcome TEXT NOT NULL,
    reason TEXT NOT NULL,
    eventsCount INTEGER NOT NULL DEFAULT 0,
    scannedAt TEXT NOT NULL,
    FOREIGN KEY (accountId) REFERENCES imap_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_email_scan_logs_scanned
    ON email_scan_logs(scannedAt DESC, id DESC);

CREATE TABLE IF NOT EXISTS imap_scan_locks (
    accountId INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    lockedAt TEXT NOT NULL,
    expiresAt TEXT NOT NULL,
    FOREIGN KEY (accountId) REFERENCES imap_accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS release_sync_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    latestVersion TEXT,
    announcementsJson TEXT NOT NULL DEFAULT '[]',
    lastCheckedAt TEXT,
    lastSyncStatus TEXT NOT NULL DEFAULT 'never',
    dismissedUpdateVersion TEXT,
    dismissedUpdateUntil TEXT,
    dismissedAnnouncementIds TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS auth_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0,
    username TEXT NOT NULL DEFAULT 'admin',
    passwordHash TEXT,
    passwordSalt TEXT,
    sessionDurationDays INTEGER NOT NULL DEFAULT 30,
    updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    userAgent TEXT,
    ipAddress TEXT,
    createdAt TEXT NOT NULL,
    lastActiveAt TEXT NOT NULL,
    expiresAt TEXT NOT NULL,
    revokedAt TEXT
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_active
    ON auth_sessions(revokedAt, expiresAt);

CREATE TABLE IF NOT EXISTS auth_passkeys (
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

CREATE TABLE IF NOT EXISTS auth_webauthn_challenges (
    challenge TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    expiresAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_login_attempts (
    ipAddress TEXT PRIMARY KEY,
    failedCount INTEGER NOT NULL DEFAULT 0,
    lockedUntil TEXT,
    lastAttemptAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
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

CREATE INDEX IF NOT EXISTS idx_api_keys_hash
    ON api_keys(keyHash);

CREATE INDEX IF NOT EXISTS idx_api_keys_revoked_expires
    ON api_keys(revokedAt, expiresAt);

CREATE TABLE IF NOT EXISTS api_request_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    apiKeyId INTEGER,
    keyPrefix TEXT,
    method TEXT NOT NULL,
    path TEXT NOT NULL,
    statusCode INTEGER NOT NULL,
    ipAddress TEXT,
    durationMs INTEGER,
    createdAt TEXT NOT NULL,
    FOREIGN KEY (apiKeyId) REFERENCES api_keys(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_api_request_logs_created
    ON api_request_logs(createdAt DESC);

CREATE TABLE IF NOT EXISTS api_key_rate_limits (
    apiKeyId INTEGER NOT NULL,
    windowStartMs INTEGER NOT NULL,
    requestCount INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (apiKeyId, windowStartMs),
    FOREIGN KEY (apiKeyId) REFERENCES api_keys(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_key_rate_limits_window
    ON api_key_rate_limits(windowStartMs);

CREATE TABLE IF NOT EXISTS search_telemetry (
    id TEXT PRIMARY KEY,
    flightId INTEGER,
    searchKind TEXT NOT NULL DEFAULT 'fare_search',
    context TEXT NOT NULL,
    route TEXT,
    flightNumber TEXT,
    departureDate TEXT,
    activeProvider TEXT NOT NULL,
    providerLabel TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'searching',
    failoverReason TEXT,
    previousProvider TEXT,
    previousProviderLabel TEXT,
    attemptNumber INTEGER NOT NULL DEFAULT 1,
    totalProviders INTEGER NOT NULL DEFAULT 1,
    startedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    completedAt TEXT
);

CREATE INDEX IF NOT EXISTS idx_search_telemetry_updated
    ON search_telemetry(updatedAt DESC);

CREATE TABLE IF NOT EXISTS flight_check_leases (
    flightId INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    leasedAt TEXT NOT NULL,
    expiresAt TEXT NOT NULL,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);
`;