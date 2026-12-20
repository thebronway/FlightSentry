import { redirect } from 'next/navigation';
import { requireServerAuth } from '@/services/auth/serverSession';
import { hasConfiguredDataSource } from '@/services/settings/dataSourceConfigured';
import { getSettingsLandingTab } from '@/utils/settingsLink';

export default function SettingsPage() {
  requireServerAuth('/settings');
  redirect(`/settings/${getSettingsLandingTab(hasConfiguredDataSource())}`);
}
