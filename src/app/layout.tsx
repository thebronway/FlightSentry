import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ThemeProvider from '@/components/ThemeProvider';
import SystemBanners from '@/components/SystemBanners';
import SearchProgressPopup from '@/components/common/SearchProgressPopup';
import { getServerAuthSnapshot } from '@/services/auth/serverSession';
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const authSnapshot = getServerAuthSnapshot();
  const initialAuthEnabled = authSnapshot.authEnabled && authSnapshot.authenticated;

  return (
    <html lang="en" className="dark">
      <body className="antialiased min-h-screen flex flex-col">
        <ThemeProvider>
          <Navbar initialAuthEnabled={initialAuthEnabled} />
          <SystemBanners />
          <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {children}
          </main>
          <SearchProgressPopup />
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}