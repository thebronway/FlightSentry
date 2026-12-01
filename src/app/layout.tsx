import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import SystemBanners from '@/components/layout/SystemBanners';
import SearchProgressPopup from '@/components/common/SearchProgressPopup';
import { getServerAuthSnapshot } from '@/services/auth/serverSession';
import { getUpdateBannerStatus } from '@/services/githubSync';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'FlightSentry',
  description: 'Self-hosted flight price tracker',
  icons: {
    icon: [
      { url: '/favicon/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon/favicon-16x16.png', sizes: '16x16', type: 'image/png' }
    ],
    shortcut: '/favicon/favicon.ico',
    apple: '/favicon/apple-touch-icon.png',
  },
  manifest: '/favicon/site.webmanifest'
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const authSnapshot = getServerAuthSnapshot();
  const initialAuthEnabled = authSnapshot.authEnabled && authSnapshot.authenticated;

  let initialLatestVersion: string | null = null;
  if (!authSnapshot.authEnabled || authSnapshot.authenticated) {
    try {
      const updateStatus = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
      initialLatestVersion = updateStatus.latestVersion;
    } catch {
      initialLatestVersion = null;
    }
  }

  return (
    <html lang="en" className="dark">
      <body className="antialiased min-h-screen flex flex-col">
        <Navbar initialAuthEnabled={initialAuthEnabled} />
        <SystemBanners />
        <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
        <SearchProgressPopup />
        <Footer initialLatestVersion={initialLatestVersion} />
      </body>
    </html>
  );
}