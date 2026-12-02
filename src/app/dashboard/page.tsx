import { redirect } from 'next/navigation';
import { initDb } from '@/db/init';
import { settingsDb } from '@/db/settings';

export const dynamic = 'force-dynamic';

export default function DashboardPage() {
  let shouldOnboard = false;
  try {
    initDb();
    const settings = settingsDb.get();
    shouldOnboard = Boolean(settings && settings.onboardingCompleted === 0);
  } catch {
    shouldOnboard = false;
  }

  if (shouldOnboard) {
    redirect('/dashboard/onboarding');
  }

  return null;
}