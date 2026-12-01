import { Suspense } from 'react';
import { cookies } from 'next/headers';
import DashboardClient from '@/components/dashboard/DashboardClient';
import { initDb } from '@/db/init';
import { settingsDb } from '@/db/settings';
import { flightDb } from '@/db/flights';
import { imapAccountsDb } from '@/db/imapAccounts';
import { checkScraperHealth, ScraperHealthResponse } from '@/services/providers/openFareScraper';
import { requireServerAuth } from '@/services/auth/serverSession';
import { sanitizeSettingsForClient } from '@/services/settings/secretMasking';
import { buildServerAuthStatus, PastFlightsSummarySnapshot } from '@/services/settings/serverPreload';
import { getTodayDateString, subtractDaysFromDateString } from '@/utils/date';
import { AuthStatusResponse, Flight, ImapAccountPublic, Settings } from '@/types';

export const dynamic = 'force-dynamic';

const VALID_VIEWS = new Set(['cards', 'condensed']);
const VALID_FILTERS = new Set(['all', 'watching', 'booked']);
const VALID_SORTS = new Set([
  'departure-soonest',
  'departure-latest',
  'price-low',
  'price-high',
  'route-az',
]);

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  requireServerAuth('/dashboard');

  let initialSettings: Settings | null = null;
  let initialFlights: Flight[] = [];
  let initialScraperHealth: ScraperHealthResponse | null = null;
  let initialImapAccounts: ImapAccountPublic[] | undefined = undefined;
  let initialAuthStatus: AuthStatusResponse | null = null;
  let initialPastSummary: PastFlightsSummarySnapshot | undefined = undefined;

  try {
    initDb();
    const rawSettings = settingsDb.get();
    initialSettings = sanitizeSettingsForClient(rawSettings);
    initialFlights = flightDb.getAll();
    initialImapAccounts = imapAccountsDb.getAllPublic();
    initialAuthStatus = buildServerAuthStatus().status;

    const retentionDays = rawSettings.pastFlightRetentionDays ?? null;
    let cutoffDate: string | null = null;
    if (typeof retentionDays === 'number' && retentionDays >= 1) {
      const todayStr = getTodayDateString(rawSettings.timezone);
      cutoffDate = subtractDaysFromDateString(todayStr, retentionDays);
    }
    const totalPastCount = flightDb.countPastFlights(null);
    const eligibleCount = cutoffDate ? flightDb.countPastFlights(cutoffDate) : totalPastCount;
    initialPastSummary = { totalPastCount, eligibleCount, cutoffDate };

    const scraperUrl = (rawSettings.openfareScraperUrl || '').trim();
    const scraperKey = (rawSettings.openfareScraperApiKey || '').trim();
    if (rawSettings.openfareScraperEnabled === 1 && scraperUrl && scraperKey) {
      try {
        initialScraperHealth = await Promise.race([
          checkScraperHealth(scraperUrl, scraperKey),
          new Promise<null>(resolve => setTimeout(() => resolve(null), 800)),
        ]);
      } catch {
        initialScraperHealth = null;
      }
    }
  } catch (err) {
    console.error('[DashboardLayout] Failed to preload initial dashboard state:', err);
  }

  const cookieStore = cookies();
  const rawView = cookieStore.get('flightsentry_dashboard_view')?.value;
  const rawFilter = cookieStore.get('flightsentry_dashboard_filter')?.value;
  const rawSort = cookieStore.get('flightsentry_dashboard_sort')?.value;
  const rawQuotaCollapsed = cookieStore.get('flightsentry_quota_collapsed')?.value;

  const initialViewMode = rawView && VALID_VIEWS.has(rawView)
    ? (rawView as 'cards' | 'condensed')
    : undefined;
  const initialFilterBy = rawFilter && VALID_FILTERS.has(rawFilter)
    ? (rawFilter as 'all' | 'watching' | 'booked')
    : undefined;
  const initialSortBy = rawSort && VALID_SORTS.has(rawSort)
    ? (rawSort as 'departure-soonest' | 'departure-latest' | 'price-low' | 'price-high' | 'route-az')
    : undefined;
  const initialQuotaCollapsed =
    rawQuotaCollapsed === 'true' ? true : rawQuotaCollapsed === 'false' ? false : undefined;

  return (
    <Suspense fallback={null}>
      <DashboardClient
        initialSettings={initialSettings}
        initialFlights={initialFlights}
        initialScraperHealth={initialScraperHealth}
        initialImapAccounts={initialImapAccounts}
        initialAuthStatus={initialAuthStatus}
        initialPastSummary={initialPastSummary}
        initialViewMode={initialViewMode}
        initialFilterBy={initialFilterBy}
        initialSortBy={initialSortBy}
        initialQuotaCollapsed={initialQuotaCollapsed}
      >
        {children}
      </DashboardClient>
    </Suspense>
  );
}