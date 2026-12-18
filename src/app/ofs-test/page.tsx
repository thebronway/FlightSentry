import { notFound } from 'next/navigation';
import { settingsDb } from '@/db/settings';
import { requireServerAuth } from '@/services/auth/serverSession';
import { getTodayDateString } from '@/utils/date';
import { isApiTesterEnabled } from '@/utils/devGate';
import OfsTestWorkspace from '@/components/ofsTest/OfsTestWorkspace';

export const dynamic = 'force-dynamic';

function computeDefaultAnchorDate(timezone?: string | null): string {
  const todayStr = getTodayDateString(timezone);
  const [yearStr, monthStr, dayStr] = todayStr.split('-');
  const baseUtc = new Date(
    Date.UTC(parseInt(yearStr, 10), parseInt(monthStr, 10) - 1, parseInt(dayStr, 10) + 21)
  );
  return baseUtc.toISOString().split('T')[0];
}

export default function OfsTestPage() {
  if (!isApiTesterEnabled()) {
    notFound();
  }

  requireServerAuth('/ofs-test');

  const settings = settingsDb.get();
  const currency = (settings.currency || 'USD').trim().toUpperCase();
  const defaultAnchorDate = computeDefaultAnchorDate(settings.timezone);

  const scraperConfigured = Boolean(
    (settings.openfareScraperUrl || '').trim() &&
      (settings.openfareScraperApiKey || '').trim()
  );
  const scraperEnabled = settings.openfareScraperEnabled === 1;

  return (
    <OfsTestWorkspace
      currency={currency}
      defaultAnchorDate={defaultAnchorDate}
      scraperConfigured={scraperConfigured}
      scraperEnabled={scraperEnabled}
    />
  );
}