export const schema = `
CREATE TABLE IF NOT EXISTS flights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    searchMode TEXT NOT NULL DEFAULT 'Route' CHECK (searchMode IN ('Route', 'FlightNumber')),
    tripType TEXT NOT NULL DEFAULT 'one_way' CHECK (tripType IN ('one_way', 'round_trip')),
    origin TEXT,
    destination TEXT,
    departureDate TEXT NOT NULL,
    departureFlexDays INTEGER NOT NULL DEFAULT 0 CHECK (departureFlexDays BETWEEN 0 AND 3),
    departureFlexDirection TEXT NOT NULL DEFAULT 'both' CHECK (departureFlexDirection IN ('both', 'before', 'after')),
    departureTime TEXT,
    arrivalTime TEXT,
    arrivalDayOffset INTEGER CHECK (arrivalDayOffset IS NULL OR (arrivalDayOffset >= 0 AND arrivalDayOffset <= 5)),
    returnDate TEXT,
    returnDepartureTime TEXT,
    returnArrivalTime TEXT,
    returnArrivalDayOffset INTEGER CHECK (returnArrivalDayOffset IS NULL OR (returnArrivalDayOffset >= 0 AND returnArrivalDayOffset <= 5)),
    airline TEXT NOT NULL,
    bookingAirline TEXT,
    flightNumber TEXT,
    legs TEXT CHECK (legs IS NULL OR json_valid(legs)),
    returnAirline TEXT,
    returnFlightNumber TEXT,
    returnLegs TEXT CHECK (returnLegs IS NULL OR json_valid(returnLegs)),
    returnOrigin TEXT,
    returnDestination TEXT,
    ignoredItineraries TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(ignoredItineraries)),
    includedAirlines TEXT,
    excludedAirlines TEXT,
    pnr TEXT,
    operatingPnr TEXT,
    fareTier TEXT NOT NULL DEFAULT 'Standard' CHECK (fareTier IN ('Basic Economy', 'Standard')),
    cabinClass TEXT NOT NULL DEFAULT 'economy' CHECK (cabinClass IN ('economy', 'premium_economy', 'business', 'first')),
    passengers INTEGER NOT NULL DEFAULT 1 CHECK (passengers BETWEEN 1 AND 9),
    carryOnBags INTEGER NOT NULL DEFAULT 0 CHECK (carryOnBags BETWEEN 0 AND 1),
    checkedBags INTEGER NOT NULL DEFAULT 0 CHECK (checkedBags BETWEEN 0 AND 2),
    estimateStandardWithBag INTEGER NOT NULL DEFAULT 1 CHECK (estimateStandardWithBag IN (0, 1)),
    baselinePrice REAL NOT NULL CHECK (baselinePrice >= 0),
    purchasePrice REAL CHECK (purchasePrice IS NULL OR purchasePrice >= 0),
    originalPurchasePrice REAL CHECK (originalPurchasePrice IS NULL OR originalPurchasePrice >= 0),
    nonFareExtrasAmount REAL CHECK (nonFareExtrasAmount IS NULL OR nonFareExtrasAmount >= 0),
    targetPrice REAL CHECK (targetPrice IS NULL OR targetPrice >= 0),
    currentPrice REAL NOT NULL CHECK (currentPrice >= 0),
    minDropDollar REAL CHECK (minDropDollar IS NULL OR minDropDollar >= 0),
    minDropPercent REAL CHECK (minDropPercent IS NULL OR (minDropPercent >= 0 AND minDropPercent <= 100)),
    notes TEXT,
    scheduleOverride TEXT CHECK (scheduleOverride IS NULL OR json_valid(scheduleOverride)),
    disableNotifications INTEGER NOT NULL DEFAULT 0 CHECK (disableNotifications IN (0, 1)),
    nextCheckAt TEXT,
    status TEXT NOT NULL DEFAULT 'Watching' CHECK (status IN ('Watching', 'Booked', 'Past')),
    wasBooked INTEGER NOT NULL DEFAULT 0 CHECK (wasBooked IN (0, 1)),
    isPaused INTEGER NOT NULL DEFAULT 0 CHECK (isPaused IN (0, 1)),
    earliestDeparture TEXT,
    latestDeparture TEXT,
    noRedeye INTEGER NOT NULL DEFAULT 0 CHECK (noRedeye IN (0, 1)),
    priceTrackingDirection TEXT NOT NULL DEFAULT 'drop' CHECK (priceTrackingDirection IN ('drop', 'increase', 'both')),
    minIncreaseDollar REAL CHECK (minIncreaseDollar IS NULL OR minIncreaseDollar >= 0),
    minIncreasePercent REAL CHECK (minIncreasePercent IS NULL OR minIncreasePercent >= 0),
    maxStops INTEGER CHECK (maxStops IS NULL OR (maxStops >= 0 AND maxStops <= 2)),
    currency TEXT,
    taxesAmount REAL CHECK (taxesAmount IS NULL OR taxesAmount >= 0),
    taxesCurrency TEXT,
    monitorRouteAlternatives INTEGER NOT NULL DEFAULT 0 CHECK (monitorRouteAlternatives IN (0, 1)),
    bookingDate TEXT,
    isManual INTEGER NOT NULL DEFAULT 0 CHECK (isManual IN (0, 1)),
    maxLayoverMinutes INTEGER CHECK (maxLayoverMinutes IS NULL OR maxLayoverMinutes >= 0),
    excludedConnectingAirports TEXT,
    maxTotalDurationMinutes INTEGER CHECK (maxTotalDurationMinutes IS NULL OR maxTotalDurationMinutes > 0),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    CHECK (isManual = 0 OR isPaused = 1),
    CHECK ((isPaused = 0 AND status != 'Past') OR nextCheckAt IS NULL),
    CHECK (tripType = 'one_way' OR (returnDate IS NOT NULL AND returnDate >= departureDate)),
    CHECK (departureFlexDays = 0 OR (tripType = 'one_way' AND searchMode = 'Route'))
);

CREATE INDEX IF NOT EXISTS idx_flights_due_queue
    ON flights(status, isPaused, isManual, nextCheckAt);

CREATE INDEX IF NOT EXISTS idx_flights_status_departure
    ON flights(status, departureDate);

CREATE TABLE IF NOT EXISTS price_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    flightId INTEGER NOT NULL,
    price REAL NOT NULL CHECK (price >= 0),
    status TEXT NOT NULL CHECK (status IN ('Success', 'SoldOut', 'Error', 'RateLimited', 'Paused', 'Booked', 'Manual')),
    airline TEXT,
    flightNumber TEXT,
    metadata TEXT CHECK (metadata IS NULL OR json_valid(metadata)),
    degradedFilters TEXT CHECK (degradedFilters IS NULL OR json_valid(degradedFilters)),
    searchWarnings TEXT CHECK (searchWarnings IS NULL OR json_valid(searchWarnings)),
    standardFareEstimated INTEGER NOT NULL DEFAULT 0 CHECK (standardFareEstimated IN (0, 1)),
    sourceUsed TEXT,
    scraperEngine TEXT CHECK (scraperEngine IS NULL OR scraperEngine IN ('google', 'kayak', 'both')),
    checkedAt TEXT NOT NULL,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_price_history_flight_status_checked
    ON price_history(flightId, status, checkedAt DESC);

CREATE INDEX IF NOT EXISTS idx_price_history_flight_checked
    ON price_history(flightId, checkedAt DESC, id DESC);

CREATE TABLE IF NOT EXISTS datasource_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL,
    route TEXT,
    flightNumber TEXT,
    departureDate TEXT,
    status TEXT NOT NULL CHECK (status IN ('Success', 'SoldOut', 'Error', 'RateLimited', 'Paused', 'Manual')),
    statusCode INTEGER,
    errorMessage TEXT,
    durationMs INTEGER CHECK (durationMs IS NULL OR durationMs >= 0),
    queriedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_datasource_logs_provider_queried
    ON datasource_logs(provider, queriedAt DESC, id DESC);

CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    serpApiKey TEXT,
    searchApiKey TEXT,
    notificationsEnabled INTEGER NOT NULL DEFAULT 1 CHECK (notificationsEnabled IN (0, 1)),
    smtpHost TEXT,
    smtpPort INTEGER CHECK (smtpPort IS NULL OR (smtpPort BETWEEN 1 AND 65535)),
    smtpUser TEXT,
    smtpPass TEXT,
    smtpFrom TEXT,
    smtpTo TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    circuitBreakerUntil TEXT,
    scheduleFarOut INTEGER NOT NULL DEFAULT 48 CHECK (scheduleFarOut >= 0),
    scheduleStandard INTEGER NOT NULL DEFAULT 24 CHECK (scheduleStandard >= 0),
    scheduleFinalStretch INTEGER NOT NULL DEFAULT 12 CHECK (scheduleFinalStretch >= 0),
    checkStartTime TEXT NOT NULL DEFAULT '06:00',
    minDropDollar REAL NOT NULL DEFAULT 15.0 CHECK (minDropDollar >= 0),
    minDropPercent REAL NOT NULL DEFAULT 5.0 CHECK (minDropPercent >= 0 AND minDropPercent <= 100),
    currency TEXT NOT NULL DEFAULT 'USD',
    minIncreaseDollar REAL NOT NULL DEFAULT 50.0 CHECK (minIncreaseDollar >= 0),
    minIncreasePercent REAL NOT NULL DEFAULT 10.0 CHECK (minIncreasePercent >= 0),
    meteredFlexMultiCreditEnabled INTEGER NOT NULL DEFAULT 0 CHECK (meteredFlexMultiCreditEnabled IN (0, 1)),
    serpApiEnabled INTEGER NOT NULL DEFAULT 0 CHECK (serpApiEnabled IN (0, 1)),
    searchApiEnabled INTEGER NOT NULL DEFAULT 0 CHECK (searchApiEnabled IN (0, 1)),
    openfareScraperEnabled INTEGER NOT NULL DEFAULT 0 CHECK (openfareScraperEnabled IN (0, 1)),
    openfareScraperUrl TEXT,
    openfareScraperApiKey TEXT,
    serpApiQuota INTEGER NOT NULL DEFAULT 100 CHECK (serpApiQuota >= 0),
    searchApiQuota INTEGER NOT NULL DEFAULT 100 CHECK (searchApiQuota >= 0),
    serpApiQuotaMode TEXT NOT NULL DEFAULT 'monthly' CHECK (serpApiQuotaMode IN ('monthly', 'one-time')),
    searchApiQuotaMode TEXT NOT NULL DEFAULT 'monthly' CHECK (searchApiQuotaMode IN ('monthly', 'one-time')),
    serpApiUsed INTEGER NOT NULL DEFAULT 0 CHECK (serpApiUsed >= 0),
    searchApiUsed INTEGER NOT NULL DEFAULT 0 CHECK (searchApiUsed >= 0),
    openfareScraperUsed INTEGER NOT NULL DEFAULT 0 CHECK (openfareScraperUsed >= 0),
    serpApiResetDate TEXT,
    searchApiResetDate TEXT,
    serpApiPaused INTEGER NOT NULL DEFAULT 0 CHECK (serpApiPaused IN (0, 1)),
    searchApiPaused INTEGER NOT NULL DEFAULT 0 CHECK (searchApiPaused IN (0, 1)),
    openfareScraperPaused INTEGER NOT NULL DEFAULT 0 CHECK (openfareScraperPaused IN (0, 1)),
    discordEnabled INTEGER NOT NULL DEFAULT 0 CHECK (discordEnabled IN (0, 1)),
    discordWebhookUrl TEXT,
    slackEnabled INTEGER NOT NULL DEFAULT 0 CHECK (slackEnabled IN (0, 1)),
    slackWebhookUrl TEXT,
    genericWebhookEnabled INTEGER NOT NULL DEFAULT 0 CHECK (genericWebhookEnabled IN (0, 1)),
    genericWebhookUrl TEXT,
    smtpEnabled INTEGER NOT NULL DEFAULT 0 CHECK (smtpEnabled IN (0, 1)),
    serpApiResetDay INTEGER NOT NULL DEFAULT 1 CHECK (serpApiResetDay BETWEEN 1 AND 31),
    searchApiResetDay INTEGER NOT NULL DEFAULT 1 CHECK (searchApiResetDay BETWEEN 1 AND 31),
    pointsCurrencies TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(pointsCurrencies)),
    globalPause INTEGER NOT NULL DEFAULT 0 CHECK (globalPause IN (0, 1)),
    defaultCabinClass TEXT NOT NULL DEFAULT 'economy' CHECK (defaultCabinClass IN ('economy', 'premium_economy', 'business', 'first')),
    defaultFareTier TEXT NOT NULL DEFAULT 'Standard' CHECK (defaultFareTier IN ('Basic Economy', 'Standard')),
    defaultPassengers INTEGER NOT NULL DEFAULT 1 CHECK (defaultPassengers BETWEEN 1 AND 9),
    defaultCarryOnBags INTEGER NOT NULL DEFAULT 0 CHECK (defaultCarryOnBags BETWEEN 0 AND 1),
    defaultCheckedBags INTEGER NOT NULL DEFAULT 0 CHECK (defaultCheckedBags BETWEEN 0 AND 2),
    defaultEstimateStandardWithBag INTEGER NOT NULL DEFAULT 1 CHECK (defaultEstimateStandardWithBag IN (0, 1)),
    defaultNoRedeye INTEGER NOT NULL DEFAULT 0 CHECK (defaultNoRedeye IN (0, 1)),
    defaultMaxStops INTEGER CHECK (defaultMaxStops IS NULL OR (defaultMaxStops >= 0 AND defaultMaxStops <= 2)),
    defaultIncludedAirlines TEXT,
    defaultExcludedAirlines TEXT,
    maxStoredItineraries INTEGER NOT NULL DEFAULT 12 CHECK (maxStoredItineraries BETWEEN 6 AND 24),
    carrierDiversityEnabled INTEGER NOT NULL DEFAULT 1 CHECK (carrierDiversityEnabled IN (0, 1)),
    defaultMaxLayoverMinutes INTEGER CHECK (defaultMaxLayoverMinutes IS NULL OR defaultMaxLayoverMinutes >= 0),
    defaultExcludedConnectingAirports TEXT,
    defaultMaxTotalDurationMinutes INTEGER CHECK (defaultMaxTotalDurationMinutes IS NULL OR defaultMaxTotalDurationMinutes > 0),
    githubSyncEnabled INTEGER NOT NULL DEFAULT 1 CHECK (githubSyncEnabled IN (0, 1)),
    pastFlightRetentionDays INTEGER CHECK (pastFlightRetentionDays IS NULL OR (pastFlightRetentionDays >= 1 AND pastFlightRetentionDays <= 3650)),
    emailScannerEnabled INTEGER NOT NULL DEFAULT 0 CHECK (emailScannerEnabled IN (0, 1)),
    emailScannerPollIntervalMinutes INTEGER NOT NULL DEFAULT 15 CHECK (emailScannerPollIntervalMinutes BETWEEN 5 AND 1440),
    emailScannerNotifyEnabled INTEGER NOT NULL DEFAULT 1 CHECK (emailScannerNotifyEnabled IN (0, 1)),
    appBaseUrl TEXT,
    onboardingCompleted INTEGER NOT NULL DEFAULT 0 CHECK (onboardingCompleted IN (0, 1)),
    timeFormat TEXT NOT NULL DEFAULT '12h' CHECK (timeFormat IN ('12h', '24h')),
    autoOpenHistoryOnAddAutomated INTEGER NOT NULL DEFAULT 1 CHECK (autoOpenHistoryOnAddAutomated IN (0, 1)),
    autoOpenHistoryOnAddManual INTEGER NOT NULL DEFAULT 1 CHECK (autoOpenHistoryOnAddManual IN (0, 1)),
    notificationChoices TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(notificationChoices)),
    recoveryAlertsEnabled INTEGER NOT NULL DEFAULT 1 CHECK (recoveryAlertsEnabled IN (0, 1))
);

CREATE TABLE IF NOT EXISTS imap_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    host TEXT NOT NULL,
    port INTEGER NOT NULL DEFAULT 993 CHECK (port BETWEEN 1 AND 65535),
    tls INTEGER NOT NULL DEFAULT 1 CHECK (tls IN (0, 1)),
    username TEXT NOT NULL,
    encryptedPassword TEXT NOT NULL,
    folder TEXT NOT NULL DEFAULT 'INBOX',
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    lastUid INTEGER NOT NULL DEFAULT 0 CHECK (lastUid >= 0),
    uidValidity INTEGER,
    baselineTimestamp TEXT NOT NULL,
    lastCheckedAt TEXT,
    lastError TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox_emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    accountId INTEGER,
    accountLabel TEXT NOT NULL,
    messageId TEXT,
    emailSubject TEXT,
    emailFrom TEXT,
    emailDate TEXT,
    eventType TEXT NOT NULL CHECK (eventType IN ('new_booking', 'rebook', 'schedule_change', 'cancellation')),
    dedupeKey TEXT NOT NULL,
    pnr TEXT,
    operatingPnr TEXT,
    airline TEXT,
    flightNumber TEXT,
    legs TEXT CHECK (legs IS NULL OR json_valid(legs)),
    origin TEXT,
    destination TEXT,
    tripType TEXT NOT NULL DEFAULT 'one_way' CHECK (tripType IN ('one_way', 'round_trip')),
    departureDate TEXT,
    departureTime TEXT,
    arrivalTime TEXT,
    returnDate TEXT,
    returnDepartureTime TEXT,
    returnArrivalTime TEXT,
    returnAirline TEXT,
    returnFlightNumber TEXT,
    returnLegs TEXT CHECK (returnLegs IS NULL OR json_valid(returnLegs)),
    returnOrigin TEXT,
    returnDestination TEXT,
    cabinClass TEXT CHECK (cabinClass IS NULL OR cabinClass IN ('economy', 'premium_economy', 'business', 'first')),
    fareTier TEXT CHECK (fareTier IS NULL OR fareTier IN ('Basic Economy', 'Standard')),
    price REAL CHECK (price IS NULL OR price >= 0),
    nonFareExtrasAmount REAL CHECK (nonFareExtrasAmount IS NULL OR nonFareExtrasAmount >= 0),
    currency TEXT,
    isPoints INTEGER NOT NULL DEFAULT 0 CHECK (isPoints IN (0, 1)),
    taxesAmount REAL CHECK (taxesAmount IS NULL OR taxesAmount >= 0),
    taxesCurrency TEXT,
    transactionDate TEXT,
    matchedFlightId INTEGER,
    confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('high', 'medium', 'low')),
    parserSource TEXT NOT NULL DEFAULT 'heuristic' CHECK (parserSource IN ('schema_org', 'schema_org_microdata', 'ics', 'heuristic')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'denied')),
    createdAt TEXT NOT NULL,
    resolvedAt TEXT,
    FOREIGN KEY (accountId) REFERENCES imap_accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (matchedFlightId) REFERENCES flights(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_inbox_emails_status_created
    ON inbox_emails(status, createdAt DESC);

CREATE INDEX IF NOT EXISTS idx_inbox_emails_dedupe
    ON inbox_emails(dedupeKey, status);

CREATE TABLE IF NOT EXISTS email_seen_messages (
    messageId TEXT PRIMARY KEY,
    accountId INTEGER,
    processedAt TEXT NOT NULL,
    FOREIGN KEY (accountId) REFERENCES imap_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_email_seen_messages_processed
    ON email_seen_messages(processedAt);

CREATE TABLE IF NOT EXISTS email_scan_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    accountId INTEGER,
    accountLabel TEXT NOT NULL,
    messageId TEXT,
    emailSubject TEXT,
    emailFrom TEXT,
    outcome TEXT NOT NULL CHECK (outcome IN ('queued', 'duplicate', 'skipped')),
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
    announcementsJson TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(announcementsJson)),
    lastCheckedAt TEXT,
    lastSyncStatus TEXT NOT NULL DEFAULT 'never' CHECK (lastSyncStatus IN ('never', 'ok', 'offline', 'error')),
    dismissedUpdateVersion TEXT,
    dismissedUpdateUntil TEXT,
    dismissedAnnouncementIds TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(dismissedAnnouncementIds))
);

CREATE TABLE IF NOT EXISTS alert_state (
    key TEXT PRIMARY KEY,
    state TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(state)),
    updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
    username TEXT NOT NULL DEFAULT 'admin',
    passwordHash TEXT,
    passwordSalt TEXT,
    sessionDurationDays INTEGER NOT NULL DEFAULT 30 CHECK (sessionDurationDays BETWEEN 1 AND 365),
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
    counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0),
    transports TEXT CHECK (transports IS NULL OR json_valid(transports)),
    deviceType TEXT,
    backedUp INTEGER NOT NULL DEFAULT 0 CHECK (backedUp IN (0, 1)),
    name TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    lastUsedAt TEXT
);

CREATE TABLE IF NOT EXISTS auth_webauthn_challenges (
    challenge TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('registration', 'authentication')),
    expiresAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_webauthn_challenges_expires
    ON auth_webauthn_challenges(expiresAt);

CREATE TABLE IF NOT EXISTS auth_login_attempts (
    ipAddress TEXT PRIMARY KEY,
    failedCount INTEGER NOT NULL DEFAULT 0 CHECK (failedCount >= 0),
    lockedUntil TEXT,
    lastAttemptAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    keyPrefix TEXT NOT NULL,
    keyHash TEXT NOT NULL UNIQUE,
    scopes TEXT NOT NULL DEFAULT '["read"]' CHECK (json_valid(scopes)),
    expiresAt TEXT,
    lastUsedAt TEXT,
    revokedAt TEXT,
    createdAt TEXT NOT NULL
);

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
    requestCount INTEGER NOT NULL DEFAULT 0 CHECK (requestCount >= 0),
    PRIMARY KEY (apiKeyId, windowStartMs),
    FOREIGN KEY (apiKeyId) REFERENCES api_keys(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_key_rate_limits_window
    ON api_key_rate_limits(windowStartMs);

CREATE TABLE IF NOT EXISTS search_telemetry (
    id TEXT PRIMARY KEY,
    flightId INTEGER,
    searchKind TEXT NOT NULL DEFAULT 'fare_search' CHECK (searchKind IN ('fare_search', 'route_lookup')),
    context TEXT NOT NULL,
    route TEXT,
    flightNumber TEXT,
    departureDate TEXT,
    activeProvider TEXT NOT NULL,
    providerLabel TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'searching' CHECK (status IN ('searching', 'failover', 'completed', 'failed')),
    subStatus TEXT,
    failoverReason TEXT,
    previousProvider TEXT,
    previousProviderLabel TEXT,
    attemptNumber INTEGER NOT NULL DEFAULT 1 CHECK (attemptNumber >= 1),
    totalProviders INTEGER NOT NULL DEFAULT 1 CHECK (totalProviders >= 1),
    startedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    completedAt TEXT,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_telemetry_updated
    ON search_telemetry(updatedAt DESC);

CREATE TABLE IF NOT EXISTS flight_schedule_baselines (
    flightId INTEGER PRIMARY KEY,
    watchKey TEXT NOT NULL,
    entries TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(entries)),
    missCount INTEGER NOT NULL DEFAULT 0 CHECK (missCount >= 0),
    capturedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS flight_schedule_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    flightId INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('renumbered', 'retimed', 'not_listed', 'ignore_moved')),
    previous TEXT NOT NULL CHECK (json_valid(previous)),
    suggestion TEXT CHECK (suggestion IS NULL OR json_valid(suggestion)),
    options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(options)),
    missCount INTEGER NOT NULL DEFAULT 0 CHECK (missCount >= 0),
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'accepted', 'dismissed', 'applied', 'cleared', 'email_applied')),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    resolvedAt TEXT,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_flight_schedule_alerts_flight_state
    ON flight_schedule_alerts(flightId, state, id DESC);

CREATE TABLE IF NOT EXISTS inbox_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL CHECK (action IN ('flight_added', 'flight_updated', 'flight_deleted', 'denied', 'switched', 'acknowledged', 'dismissed', 'stopped_tracking', 'superseded')),
    flightId INTEGER,
    emailId INTEGER,
    scheduleChangeId INTEGER,
    details TEXT NOT NULL CHECK (json_valid(details)),
    handledAt TEXT NOT NULL,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE,
    FOREIGN KEY (emailId) REFERENCES inbox_emails(id) ON DELETE CASCADE,
    FOREIGN KEY (scheduleChangeId) REFERENCES flight_schedule_alerts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_inbox_actions_handled
    ON inbox_actions(handledAt DESC, id DESC);

CREATE TABLE IF NOT EXISTS flight_check_leases (
    flightId INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    leasedAt TEXT NOT NULL,
    expiresAt TEXT NOT NULL,
    FOREIGN KEY (flightId) REFERENCES flights(id) ON DELETE CASCADE
);
`;