import { Suspense } from 'react';
import SettingsForm from '@/components/settings/SettingsForm';
import { requireServerAuth } from '@/services/auth/serverSession';
import { preloadSettingsData } from '@/services/settings/serverPreload';

export const dynamic = 'force-dynamic';

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  requireServerAuth('/settings/general');
  const initialData = await preloadSettingsData();

  return (
    <div>
      <div className="mb-4 sm:mb-6">
        <h1 className="text-2xl font-bold text-slate-100">Settings</h1>
      </div>
      <div className="w-full bg-gunmetal-card p-4 sm:p-6 rounded-lg shadow-sm border border-gunmetal-border transition-colors">
        <Suspense fallback={null}>
          <SettingsForm initialData={initialData} />
        </Suspense>
        {children}
      </div>
    </div>
  );
}