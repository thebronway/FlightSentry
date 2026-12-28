export type RowNormalizer = (row: Record<string, unknown>) => Record<string, unknown>;

function toSqlBool(val: unknown, fallback: 0 | 1 = 0): 0 | 1 {
  if (val === 1 || val === true || val === '1' || val === 'true') return 1;
  if (val === 0 || val === false || val === '0' || val === 'false') return 0;
  return fallback;
}

function clampNonNegativeNumber(val: unknown, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function clampOptionalNonNegativeNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function clampIntRange(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? Math.trunc(val) : parseInt(String(val), 10);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function ensureValidJsonOrDefault(val: unknown, fallbackJson: string): string {
  if (typeof val !== 'string' || !val.trim()) return fallbackJson;
  try {
    JSON.parse(val);
    return val;
  } catch {
    return fallbackJson;
  }
}

function ensureValidJsonOrNull(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  try {
    JSON.parse(trimmed);
    return trimmed;
  } catch {
    return null;
  }
}

function normalizeEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  if (typeof val === 'string' && (allowed as readonly string[]).includes(val)) {
    return val as T;
  }
  return fallback;
}

function normalizeOptionalEnum<T extends string>(
  val: unknown,
  allowed: readonly T[]
): T | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string' && (allowed as readonly string[]).includes(val)) {
    return val as T;
  }
  return null;
}

const normalizeSettingsRow: RowNormalizer = (row) => {
  const out = { ...row };
  const nowDay = 1;

  for (const boolCol of [
    'notificationsEnabled',
    'serpApiEnabled',
    'searchApiEnabled',
    'openfareScraperEnabled',
    'openfareScraperPrioritizeFirst',
    'serpApiPaused',
    'searchApiPaused',
    'openfareScraperPaused',
    'discordEnabled',
    'slackEnabled',
    'genericWebhookEnabled',
    'smtpEnabled',
    'globalPause',
    'defaultEstimateStandardWithBag',
    'defaultNoRedeye',
    'carrierDiversityEnabled',
    'githubSyncEnabled',
    'emailScannerEnabled',
    'emailScannerNotifyEnabled',
    'onboardingCompleted',
    'autoOpenHistoryOnAddAutomated',
    'autoOpenHistoryOnAddManual',
    'meteredFlexMultiCreditEnabled',
  ]) {
    if (boolCol in out && out[boolCol] !== undefined && out[boolCol] !== null) {
      out[boolCol] = toSqlBool(out[boolCol], 0);
    }
  }

  if ('smtpPort' in out) {
    const p = out.smtpPort;
    if (p === null || p === undefined || p === '') {
      out.smtpPort = null;
    } else {
      const num = Number(p);
      out.smtpPort = Number.isInteger(num) && num >= 1 && num <= 65535 ? num : null;
    }
  }

  if ('scheduleFarOut' in out && out.scheduleFarOut !== undefined) {
    out.scheduleFarOut = Math.round(clampNonNegativeNumber(out.scheduleFarOut, 48));
  }
  if ('scheduleStandard' in out && out.scheduleStandard !== undefined) {
    out.scheduleStandard = Math.round(clampNonNegativeNumber(out.scheduleStandard, 24));
  }
  if ('scheduleFinalStretch' in out && out.scheduleFinalStretch !== undefined) {
    out.scheduleFinalStretch = Math.round(clampNonNegativeNumber(out.scheduleFinalStretch, 12));
  }
  if ('minDropDollar' in out && out.minDropDollar !== undefined) {
    out.minDropDollar = clampNonNegativeNumber(out.minDropDollar, 15);
  }
  if ('minDropPercent' in out && out.minDropPercent !== undefined) {
    const pct = clampNonNegativeNumber(out.minDropPercent, 5);
    out.minDropPercent = Math.min(100, pct);
  }
  if ('minIncreaseDollar' in out && out.minIncreaseDollar !== undefined) {
    out.minIncreaseDollar = clampNonNegativeNumber(out.minIncreaseDollar, 50);
  }
  if ('minIncreasePercent' in out && out.minIncreasePercent !== undefined) {
    out.minIncreasePercent = clampNonNegativeNumber(out.minIncreasePercent, 10);
  }
  if ('fallbackStrategyMode' in out && out.fallbackStrategyMode !== undefined) {
    out.fallbackStrategyMode = normalizeEnum(
      out.fallbackStrategyMode,
      ['sequential-query', 'balanced-usage', 'exhaust-quota'] as const,
      'sequential-query'
    );
  }
  if ('roundRobinIndex' in out && out.roundRobinIndex !== undefined) {
    out.roundRobinIndex = Math.round(clampNonNegativeNumber(out.roundRobinIndex, 0));
  }
  for (const counterCol of [
    'serpApiQuota',
    'searchApiQuota',
    'serpApiUsed',
    'searchApiUsed',
    'openfareScraperUsed',
  ]) {
    if (counterCol in out && out[counterCol] !== undefined) {
      out[counterCol] = Math.round(clampNonNegativeNumber(out[counterCol], 0));
    }
  }
  for (const modeCol of ['serpApiQuotaMode', 'searchApiQuotaMode']) {
    if (modeCol in out && out[modeCol] !== undefined) {
      out[modeCol] = normalizeEnum(out[modeCol], ['monthly', 'one-time'] as const, 'monthly');
    }
  }
  if ('serpApiResetDay' in out && out.serpApiResetDay !== undefined) {
    out.serpApiResetDay = clampIntRange(out.serpApiResetDay, 1, 31, nowDay);
  }
  if ('searchApiResetDay' in out && out.searchApiResetDay !== undefined) {
    out.searchApiResetDay = clampIntRange(out.searchApiResetDay, 1, 31, nowDay);
  }
  if ('pointsCurrencies' in out && out.pointsCurrencies !== undefined) {
    out.pointsCurrencies = ensureValidJsonOrDefault(out.pointsCurrencies, '[]');
  }
  if ('defaultCabinClass' in out && out.defaultCabinClass !== undefined) {
    out.defaultCabinClass = normalizeEnum(
      out.defaultCabinClass,
      ['economy', 'premium_economy', 'business', 'first'] as const,
      'economy'
    );
  }
  if ('defaultFareTier' in out && out.defaultFareTier !== undefined) {
    out.defaultFareTier = normalizeEnum(
      out.defaultFareTier,
      ['Basic Economy', 'Standard'] as const,
      'Standard'
    );
  }
  if ('defaultPassengers' in out && out.defaultPassengers !== undefined) {
    out.defaultPassengers = clampIntRange(out.defaultPassengers, 1, 9, 1);
  }
  if ('defaultCarryOnBags' in out && out.defaultCarryOnBags !== undefined) {
    out.defaultCarryOnBags = clampIntRange(out.defaultCarryOnBags, 0, 1, 0);
  }
  if ('defaultCheckedBags' in out && out.defaultCheckedBags !== undefined) {
    out.defaultCheckedBags = clampIntRange(out.defaultCheckedBags, 0, 2, 0);
  }
  if ('defaultMaxStops' in out) {
    const s = out.defaultMaxStops;
    if (s === null || s === undefined || s === '') {
      out.defaultMaxStops = null;
    } else {
      const n = Number(s);
      out.defaultMaxStops = Number.isInteger(n) && n >= 0 && n <= 2 ? n : null;
    }
  }
  if ('maxStoredItineraries' in out && out.maxStoredItineraries !== undefined) {
    out.maxStoredItineraries = clampIntRange(out.maxStoredItineraries, 6, 24, 12);
  }
  if ('defaultMaxLayoverMinutes' in out) {
    const v = clampOptionalNonNegativeNumber(out.defaultMaxLayoverMinutes);
    out.defaultMaxLayoverMinutes = v !== null ? Math.round(v) : null;
  }
  if ('defaultMaxTotalDurationMinutes' in out) {
    const v = clampOptionalNonNegativeNumber(out.defaultMaxTotalDurationMinutes);
    out.defaultMaxTotalDurationMinutes = v !== null && v > 0 ? Math.round(v) : null;
  }
  if ('pastFlightRetentionDays' in out) {
    const r = out.pastFlightRetentionDays;
    if (r === null || r === undefined || r === '') {
      out.pastFlightRetentionDays = null;
    } else {
      out.pastFlightRetentionDays = clampIntRange(r, 1, 3650, 365);
    }
  }
  if (
    'emailScannerPollIntervalMinutes' in out &&
    out.emailScannerPollIntervalMinutes !== undefined
  ) {
    out.emailScannerPollIntervalMinutes = clampIntRange(
      out.emailScannerPollIntervalMinutes,
      5,
      1440,
      15
    );
  }
  if ('timeFormat' in out && out.timeFormat !== undefined) {
    out.timeFormat = normalizeEnum(out.timeFormat, ['12h', '24h'] as const, '12h');
  }

  return out;
};

const normalizeFlightRow: RowNormalizer = (row) => {
  const out = { ...row };
  const nowIso = new Date().toISOString();

  out.searchMode = normalizeEnum(out.searchMode, ['Route', 'FlightNumber'] as const, 'Route');
  out.tripType = normalizeEnum(out.tripType, ['one_way', 'round_trip'] as const, 'one_way');
  if (
    out.tripType === 'round_trip' &&
    (typeof out.returnDate !== 'string' ||
      !out.returnDate.trim() ||
      (typeof out.departureDate === 'string' && out.returnDate < out.departureDate))
  ) {
    out.tripType = 'one_way';
    out.returnDate = null;
  }
  if ('departureFlexDays' in out && out.departureFlexDays !== undefined) {
    const clampedFlex = clampIntRange(out.departureFlexDays, 0, 3, 0);
    out.departureFlexDays =
      out.tripType === 'one_way' && out.searchMode === 'Route' ? clampedFlex : 0;
  }
  if ('departureFlexDirection' in out && out.departureFlexDirection !== undefined) {
    out.departureFlexDirection = normalizeEnum(
      out.departureFlexDirection,
      ['both', 'before', 'after'] as const,
      'both'
    );
  }
  out.fareTier = normalizeEnum(out.fareTier, ['Basic Economy', 'Standard'] as const, 'Standard');
  out.cabinClass = normalizeEnum(
    out.cabinClass,
    ['economy', 'premium_economy', 'business', 'first'] as const,
    'economy'
  );
  if ('passengers' in out && out.passengers !== undefined) {
    out.passengers = clampIntRange(out.passengers, 1, 9, 1);
  }
  if ('carryOnBags' in out && out.carryOnBags !== undefined) {
    out.carryOnBags = clampIntRange(out.carryOnBags, 0, 1, 0);
  }
  if ('checkedBags' in out && out.checkedBags !== undefined) {
    out.checkedBags = clampIntRange(out.checkedBags, 0, 2, 0);
  }
  if ('estimateStandardWithBag' in out && out.estimateStandardWithBag !== undefined) {
    out.estimateStandardWithBag = toSqlBool(out.estimateStandardWithBag, 1);
  }
  out.status = normalizeEnum(out.status, ['Watching', 'Booked', 'Past'] as const, 'Watching');
  out.priceTrackingDirection = normalizeEnum(
    out.priceTrackingDirection,
    ['drop', 'increase', 'both'] as const,
    'drop'
  );

  if (out.airline === null || out.airline === undefined) {
    out.airline = '';
  }

  out.baselinePrice = clampNonNegativeNumber(out.baselinePrice, 0);
  out.currentPrice = clampNonNegativeNumber(out.currentPrice, out.baselinePrice as number);
  out.purchasePrice = clampOptionalNonNegativeNumber(out.purchasePrice);
  out.originalPurchasePrice = clampOptionalNonNegativeNumber(out.originalPurchasePrice);
  if ('nonFareExtrasAmount' in out) {
    const extras = clampOptionalNonNegativeNumber(out.nonFareExtrasAmount);
    out.nonFareExtrasAmount = extras !== null && extras > 0 ? extras : null;
  }
  out.targetPrice = clampOptionalNonNegativeNumber(out.targetPrice);
  out.minDropDollar = clampOptionalNonNegativeNumber(out.minDropDollar);

  const dropPct = clampOptionalNonNegativeNumber(out.minDropPercent);
  out.minDropPercent = dropPct !== null ? Math.min(100, dropPct) : null;

  out.minIncreaseDollar = clampOptionalNonNegativeNumber(out.minIncreaseDollar);
  out.minIncreasePercent = clampOptionalNonNegativeNumber(out.minIncreasePercent);
  out.taxesAmount = clampOptionalNonNegativeNumber(out.taxesAmount);

  if ('arrivalDayOffset' in out) {
    const off = out.arrivalDayOffset;
    if (off === null || off === undefined || off === '') {
      out.arrivalDayOffset = null;
    } else {
      const n = Number(off);
      out.arrivalDayOffset = Number.isInteger(n) && n >= 0 && n <= 5 ? n : null;
    }
  }

  if ('returnArrivalDayOffset' in out) {
    const off = out.returnArrivalDayOffset;
    if (off === null || off === undefined || off === '') {
      out.returnArrivalDayOffset = null;
    } else {
      const n = Number(off);
      out.returnArrivalDayOffset = Number.isInteger(n) && n >= 0 && n <= 5 ? n : null;
    }
  }

  if ('maxStops' in out) {
    const s = out.maxStops;
    if (s === null || s === undefined || s === '') {
      out.maxStops = null;
    } else {
      const n = Number(s);
      out.maxStops = Number.isInteger(n) && n >= 0 && n <= 2 ? n : null;
    }
  }

  if ('maxLayoverMinutes' in out) {
    const v = clampOptionalNonNegativeNumber(out.maxLayoverMinutes);
    out.maxLayoverMinutes = v !== null ? Math.round(v) : null;
  }

  if ('maxTotalDurationMinutes' in out) {
    const v = clampOptionalNonNegativeNumber(out.maxTotalDurationMinutes);
    out.maxTotalDurationMinutes = v !== null && v > 0 ? Math.round(v) : null;
  }

  out.legs = ensureValidJsonOrNull(out.legs);
  if ('returnLegs' in out) {
    out.returnLegs = ensureValidJsonOrNull(out.returnLegs);
  }
  out.scheduleOverride = ensureValidJsonOrNull(out.scheduleOverride);
  if ('ignoredItineraries' in out) {
    out.ignoredItineraries = ensureValidJsonOrDefault(out.ignoredItineraries, '[]');
  }

  out.disableNotifications = toSqlBool(out.disableNotifications, 0);
  out.noRedeye = toSqlBool(out.noRedeye, 0);
  out.monitorRouteAlternatives = toSqlBool(out.monitorRouteAlternatives, 0);
  out.isManual = toSqlBool(out.isManual, 0);

  // Table-level CHECK invariant 1: CHECK (isManual = 0 OR isPaused = 1)
  let isPaused = toSqlBool(out.isPaused, 0);
  if (out.isManual === 1) {
    isPaused = 1;
  }
  out.isPaused = isPaused;

  // Backfill or normalize wasBooked
  if (out.wasBooked === undefined || out.wasBooked === null) {
    const hasPaid =
      typeof out.purchasePrice === 'number' && out.purchasePrice > 0;
    out.wasBooked = out.status === 'Booked' || (out.status === 'Past' && hasPaid) ? 1 : 0;
  } else {
    out.wasBooked = out.status === 'Booked' ? 1 : toSqlBool(out.wasBooked, 0);
  }

  // Table-level CHECK invariant 2: CHECK ((isPaused = 0 AND status != 'Past') OR nextCheckAt IS NULL)
  if (isPaused === 1 || out.status === 'Past') {
    out.nextCheckAt = null;
  }

  if (!out.createdAt || typeof out.createdAt !== 'string') {
    out.createdAt = nowIso;
  }
  if (!out.updatedAt || typeof out.updatedAt !== 'string') {
    out.updatedAt = out.createdAt;
  }

  return out;
};

const normalizePriceHistoryRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.price = clampNonNegativeNumber(out.price, 0);
  out.status = normalizeEnum(
    out.status,
    ['Success', 'SoldOut', 'Error', 'RateLimited', 'Paused', 'Booked', 'Manual'] as const,
    'Error'
  );
  out.metadata = ensureValidJsonOrNull(out.metadata);
  if ('degradedFilters' in out) {
    out.degradedFilters = ensureValidJsonOrNull(out.degradedFilters);
  }
  if ('standardFareEstimated' in out && out.standardFareEstimated !== undefined) {
    out.standardFareEstimated = toSqlBool(out.standardFareEstimated, 0);
  }
  if ('scraperEngine' in out) {
    out.scraperEngine = normalizeOptionalEnum(out.scraperEngine, [
      'google',
      'kayak',
      'both',
    ] as const);
  }
  if (!out.checkedAt || typeof out.checkedAt !== 'string') {
    out.checkedAt = new Date().toISOString();
  }
  return out;
};

const normalizeImapAccountRow: RowNormalizer = (row) => {
  const out = { ...row };
  const nowIso = new Date().toISOString();
  out.port = clampIntRange(out.port, 1, 65535, 993);
  out.tls = toSqlBool(out.tls, 1);
  out.enabled = toSqlBool(out.enabled, 1);
  out.lastUid = Math.round(clampNonNegativeNumber(out.lastUid, 0));
  if (!out.folder || typeof out.folder !== 'string') {
    out.folder = 'INBOX';
  }
  if (!out.baselineTimestamp || typeof out.baselineTimestamp !== 'string') {
    out.baselineTimestamp = nowIso;
  }
  if (!out.createdAt || typeof out.createdAt !== 'string') {
    out.createdAt = nowIso;
  }
  if (!out.updatedAt || typeof out.updatedAt !== 'string') {
    out.updatedAt = out.createdAt;
  }
  return out;
};

const normalizeInboxEmailRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.eventType = normalizeEnum(
    out.eventType,
    ['new_booking', 'rebook', 'schedule_change', 'cancellation'] as const,
    'new_booking'
  );
  if ('tripType' in out) {
    out.tripType = normalizeEnum(out.tripType, ['one_way', 'round_trip'] as const, 'one_way');
  }
  if ('legs' in out) {
    out.legs = ensureValidJsonOrNull(out.legs);
  }
  if ('returnLegs' in out) {
    out.returnLegs = ensureValidJsonOrNull(out.returnLegs);
  }
  out.cabinClass = normalizeOptionalEnum(out.cabinClass, [
    'economy',
    'premium_economy',
    'business',
    'first',
  ] as const);
  out.fareTier = normalizeOptionalEnum(out.fareTier, ['Basic Economy', 'Standard'] as const);
  out.price = clampOptionalNonNegativeNumber(out.price);
  if ('nonFareExtrasAmount' in out) {
    const extras = clampOptionalNonNegativeNumber(out.nonFareExtrasAmount);
    out.nonFareExtrasAmount = extras !== null && extras > 0 ? extras : null;
  }
  out.isPoints = toSqlBool(out.isPoints, 0);
  out.taxesAmount = clampOptionalNonNegativeNumber(out.taxesAmount);
  out.confidence = normalizeEnum(out.confidence, ['high', 'medium', 'low'] as const, 'medium');
  out.parserSource = normalizeEnum(
    out.parserSource,
    ['schema_org', 'schema_org_microdata', 'ics', 'heuristic'] as const,
    'heuristic'
  );
  out.status = normalizeEnum(out.status, ['pending', 'applied', 'denied'] as const, 'pending');
  if (!out.createdAt || typeof out.createdAt !== 'string') {
    out.createdAt = new Date().toISOString();
  }
  return out;
};

const normalizeEmailScanLogRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.outcome = normalizeEnum(out.outcome, ['queued', 'duplicate', 'skipped'] as const, 'skipped');
  out.eventsCount = Math.round(clampNonNegativeNumber(out.eventsCount, 0));
  if (!out.scannedAt || typeof out.scannedAt !== 'string') {
    out.scannedAt = new Date().toISOString();
  }
  return out;
};

const normalizeReleaseSyncRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.announcementsJson = ensureValidJsonOrDefault(out.announcementsJson, '[]');
  out.dismissedAnnouncementIds = ensureValidJsonOrDefault(out.dismissedAnnouncementIds, '[]');
  out.lastSyncStatus = normalizeEnum(
    out.lastSyncStatus,
    ['never', 'ok', 'offline', 'error'] as const,
    'never'
  );
  return out;
};

const normalizeAuthConfigRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.enabled = toSqlBool(out.enabled, 0);
  out.sessionDurationDays = clampIntRange(out.sessionDurationDays, 1, 365, 30);
  if (!out.username || typeof out.username !== 'string') {
    out.username = 'admin';
  }
  if (!out.updatedAt || typeof out.updatedAt !== 'string') {
    out.updatedAt = new Date().toISOString();
  }
  return out;
};

const normalizeAuthPasskeyRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.counter = Math.round(clampNonNegativeNumber(out.counter, 0));
  out.transports = ensureValidJsonOrNull(out.transports);
  out.backedUp = toSqlBool(out.backedUp, 0);
  if (!out.createdAt || typeof out.createdAt !== 'string') {
    out.createdAt = new Date().toISOString();
  }
  return out;
};

const normalizeAuthLoginAttemptRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.failedCount = Math.round(clampNonNegativeNumber(out.failedCount, 0));
  if (!out.lastAttemptAt || typeof out.lastAttemptAt !== 'string') {
    out.lastAttemptAt = new Date().toISOString();
  }
  return out;
};

const normalizeApiKeyRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.scopes = ensureValidJsonOrDefault(out.scopes, '["read"]');
  if (!out.createdAt || typeof out.createdAt !== 'string') {
    out.createdAt = new Date().toISOString();
  }
  return out;
};

const normalizeDatasourceLogRow: RowNormalizer = (row) => {
  const out = { ...row };
  out.status = normalizeEnum(
    out.status,
    ['Success', 'SoldOut', 'Error', 'RateLimited', 'Paused', 'Manual'] as const,
    'Error'
  );
  const dur = clampOptionalNonNegativeNumber(out.durationMs);
  out.durationMs = dur !== null ? Math.round(dur) : null;
  if (!out.queriedAt || typeof out.queriedAt !== 'string') {
    out.queriedAt = new Date().toISOString();
  }
  return out;
};

export const TABLE_ROW_NORMALIZERS: Record<string, RowNormalizer> = {
  settings: normalizeSettingsRow,
  flights: normalizeFlightRow,
  price_history: normalizePriceHistoryRow,
  imap_accounts: normalizeImapAccountRow,
  inbox_emails: normalizeInboxEmailRow,
  email_scan_logs: normalizeEmailScanLogRow,
  release_sync_state: normalizeReleaseSyncRow,
  auth_config: normalizeAuthConfigRow,
  auth_passkeys: normalizeAuthPasskeyRow,
  auth_login_attempts: normalizeAuthLoginAttemptRow,
  api_keys: normalizeApiKeyRow,
  datasource_logs: normalizeDatasourceLogRow,
};