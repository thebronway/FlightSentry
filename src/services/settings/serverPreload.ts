import { cookies } from 'next/headers';
import { initDb } from '@/db/init';
import { settingsDb } from '@/db/settings';
import { flightDb } from '@/db/flights';
import { imapAccountsDb } from '@/db/imapAccounts';
import { emailScanLogsDb } from '@/db/emailScanLogs';
import { authDb } from '@/db/auth';
import { apiKeysDb } from '@/db/apiKeys';
import { sanitizeSettingsForClient } from '@/services/settings/secretMasking';
import { checkScraperHealth, ScraperHealthResponse } from '@/services/providers/openFareScraper';
import { getUpdateBannerStatus } from '@/services/githubSync';
import { isEnvAuthManaged } from '@/services/auth/bootstrap';
import { SESSION_COOKIE_NAME, verifySignedSessionToken } from '@/services/auth/session';
import { getTodayDateString, subtractDaysFromDateString } from '@/utils/date';
import { ApiKeyPublic, AuthPasskeyPublic, AuthSessionPublic, AuthStatusResponse, EmailScanLog, Flight, ImapAccountPublic, Settings, UpdateBannerStatus } from '@/types';

export interface PastFlightsSummarySnapshot {
  totalPastCount: number;
  eligibleCount: number;
  cutoffDate: string | null;
}

export interface SecurityPreloadSnapshot {
  status: AuthStatusResponse;
  passkeys: AuthPasskeyPublic[];
  sessions: AuthSessionPublic[];
  apiKeys: ApiKeyPublic[];
}

export interface SettingsPreloadData {
  settings: Settings;
  flights: Flight[];
  updateStatus: UpdateBannerStatus | null;
  scraperHealth: ScraperHealthResponse | null;
  pastFlightsSummary: PastFlightsSummarySnapshot;
  imapAccounts: ImapAccountPublic[];
  emailScanLogs: EmailScanLog[];
  security: SecurityPreloadSnapshot;
}

export function normalizeStrategyOrder(rawStrategy?: string | null): string {
  const allKeys = ['serpapi', 'searchapi', 'openfarescraper'];
  const normalized = (rawStrategy || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => allKeys.includes(s));
  const result: string[] = [];
  for (const key of normalized) {
    if (!result.includes(key)) result.push(key);
  }
  for (const key of allKeys) {
    if (!result.includes(key)) result.push(key);
  }
  return result.join(',');
}

export function buildServerAuthStatus(): { status: AuthStatusResponse; currentSessionId: string | null } {
  const config = authDb.getConfig();
  const authEnabled = config.enabled === 1;
  const passkeyCount = authDb.countPasskeys();

  let currentSessionId: string | null = null;
  if (authEnabled) {
    try {
      const cookieStore = cookies();
      const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      const verified = verifySignedSessionToken(token);
      if (verified) {
        const session = authDb.getValidSession(verified.sessionId);
        if (session) {
          currentSessionId = session.id;
        }
      }
    } catch {
      currentSessionId = null;
    }
  }

  return {
    currentSessionId,
    status: {
      authEnabled,
      authenticated: true,
      username: config.username,
      envManaged: isEnvAuthManaged(),
      hasPassword: Boolean(config.passwordHash && config.passwordSalt),
      hasPasskeys: passkeyCount > 0,
      passkeyCount,
      currentSessionId,
      sessionDurationDays: config.sessionDurationDays || 30,
    },
  };
}

export async function preloadSettingsData(): Promise<SettingsPreloadData | null> {
  try {
    initDb();
    const rawSettings = settingsDb.get();
    const containerTz = process.env.TZ;
    if (containerTz && containerTz !== 'UTC' && (!rawSettings.timezone || rawSettings.timezone === 'UTC')) {
      settingsDb.update({ timezone: containerTz });
      rawSettings.timezone = containerTz;
    }

    const sanitized = sanitizeSettingsForClient(rawSettings);
    const settings: Settings = {
      ...sanitized,
      dataSourceStrategy: normalizeStrategyOrder(sanitized.dataSourceStrategy),
    };

    const flights = flightDb.getAll();

    const retentionDays = rawSettings.pastFlightRetentionDays ?? null;
    let cutoffDate: string | null = null;
    if (typeof retentionDays === 'number' && retentionDays >= 1) {
      const todayStr = getTodayDateString(rawSettings.timezone);
      cutoffDate = subtractDaysFromDateString(todayStr, retentionDays);
    }
    const totalPastCount = flightDb.countPastFlights(null);
    const eligibleCount = cutoffDate ? flightDb.countPastFlights(cutoffDate) : totalPastCount;

    const imapAccounts = imapAccountsDb.getAllPublic();
    const emailScanLogs = emailScanLogsDb.listRecent(50);

    const { status: authStatus, currentSessionId } = buildServerAuthStatus();
    const security: SecurityPreloadSnapshot = {
      status: authStatus,
      passkeys: authDb.listPasskeysPublic(),
      sessions: authDb.listActiveSessions(currentSessionId),
      apiKeys: apiKeysDb.listAll(),
    };

    let updateStatus: UpdateBannerStatus | null = null;
    try {
      updateStatus = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
    } catch {
      updateStatus = null;
    }

    let scraperHealth: ScraperHealthResponse | null = null;
    const scraperUrl = (rawSettings.openfareScraperUrl || '').trim();
    const scraperKey = (rawSettings.openfareScraperApiKey || '').trim();
    if (rawSettings.openfareScraperEnabled === 1 && scraperUrl && scraperKey) {
      try {
        scraperHealth = await Promise.race([
          checkScraperHealth(scraperUrl, scraperKey),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
        ]);
      } catch {
        scraperHealth = null;
      }
    }

    return {
      settings,
      flights,
      updateStatus,
      scraperHealth,
      pastFlightsSummary: {
        totalPastCount,
        eligibleCount,
        cutoffDate,
      },
      imapAccounts,
      emailScanLogs,
      security,
    };
  } catch (err) {
    console.error('[SettingsPreload] Failed to preload settings data:', err);
    return null;
  }
}