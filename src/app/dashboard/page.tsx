import { redirect } from 'next/navigation';
import { initDb } from '@/db/init';
import { settingsDb } from '@/db/settings';

export const dynamic = 'force-dynamic';

interface DashboardPageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

export default function DashboardPage({ searchParams }: DashboardPageProps) {
  const hasWizardParam = searchParams !== undefined && 'wizard' in searchParams;

  if (!hasWizardParam) {
    let shouldOnboard = false;
    try {
      initDb();
      const settings = settingsDb.get();
      shouldOnboard = Boolean(settings && settings.onboardingCompleted === 0);
    } catch {
      shouldOnboard = false;
    }

    if (shouldOnboard) {
      redirect('/dashboard?wizard=welcome');
    }
  }

  return null;
}