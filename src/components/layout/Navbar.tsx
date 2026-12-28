'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Settings, LayoutDashboard, Inbox, LogOut, HelpCircle } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { isAnyModalOpen, subscribeModalState } from '@/components/common/modalState';
import { INBOX_PATH, navigateDashboardModalUrl } from '@/components/dashboard/useDashboardRouteModal';
import { INBOX_UPDATED_EVENT, OPEN_INBOX_EVENT } from '@/components/inbox/inboxEvents';
import { DATA_SOURCES_CHANGED_EVENT, DataSourcesChangedDetail, getSettingsLandingTab } from '@/utils/settingsLink';

interface NavbarProps {
  initialAuthEnabled?: boolean;
  initialHasDataSource?: boolean;
}

export default function Navbar({ initialAuthEnabled = false, initialHasDataSource = true }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/login';
  const [pendingInboxCount, setPendingInboxCount] = useState(0);
  const [authEnabled, setAuthEnabled] = useState(initialAuthEnabled);
  const [hasDataSource, setHasDataSource] = useState(initialHasDataSource);
  const [signingOut, setSigningOut] = useState(false);
  const deferredInboxRefreshRef = useRef(false);

  const fetchAuthStatus = useCallback(async () => {
    if (isLoginPage) return;
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setAuthEnabled(Boolean(data.authEnabled && data.authenticated));
      }
    } catch {
      // Ignore transient network errors
    }
  }, [isLoginPage]);

  const fetchInboxCount = useCallback(async () => {
    if (isLoginPage) return;
    try {
      // Emails plus schedule changes found by price checks
      const res = await fetch('/api/inbox/count', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setPendingInboxCount(typeof data.counts?.total === 'number' ? data.counts.total : 0);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [isLoginPage]);

  useEffect(() => {
    if (isLoginPage) return;
    void fetchAuthStatus();
    void fetchInboxCount();

    const handleInboxUpdated = () => {
      if (isAnyModalOpen()) {
        deferredInboxRefreshRef.current = true;
        return;
      }
      deferredInboxRefreshRef.current = false;
      void fetchInboxCount();
    };
    const handleFocusSync = () => {
      if (isAnyModalOpen()) return;
      void fetchInboxCount();
    };
    const handleAuthChanged = () => {
      void fetchAuthStatus();
    };
    const unsubscribeModal = subscribeModalState((modalOpen) => {
      if (!modalOpen && deferredInboxRefreshRef.current) {
        deferredInboxRefreshRef.current = false;
        void fetchInboxCount();
      }
    });

    window.addEventListener(INBOX_UPDATED_EVENT, handleInboxUpdated);
    window.addEventListener('flightsentry:auth-changed', handleAuthChanged);
    window.addEventListener('focus', handleFocusSync);
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !isAnyModalOpen()) {
        void fetchInboxCount();
      }
    }, 45000);

    return () => {
      unsubscribeModal();
      window.removeEventListener(INBOX_UPDATED_EVENT, handleInboxUpdated);
      window.removeEventListener('flightsentry:auth-changed', handleAuthChanged);
      window.removeEventListener('focus', handleFocusSync);
      clearInterval(interval);
    };
  }, [isLoginPage, fetchAuthStatus, fetchInboxCount]);

  useEffect(() => {
    const handleDataSourcesChanged = (event: Event) => {
      setHasDataSource((event as CustomEvent<DataSourcesChangedDetail>).detail.configured);
    };
    window.addEventListener(DATA_SOURCES_CHANGED_EVENT, handleDataSourcesChanged);
    return () => window.removeEventListener(DATA_SOURCES_CHANGED_EVENT, handleDataSourcesChanged);
  }, []);

  const handleOpenInbox = () => {
    if (typeof window !== 'undefined' && window.location.pathname === INBOX_PATH) {
      window.dispatchEvent(new CustomEvent(OPEN_INBOX_EVENT));
    } else if (pathname.startsWith('/dashboard')) {
      navigateDashboardModalUrl(INBOX_PATH);
    } else {
      router.push(INBOX_PATH);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed to login even on transient error
    } finally {
      window.location.assign('/login');
    }
  };

  if (isLoginPage) {
    return null;
  }

  return (
    <nav className="bg-gunmetal-nav shadow-sm border-b border-gunmetal-border transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center space-x-2 sm:space-x-3 text-white flex-shrink-0">
          <Image src="/FlightSentry-icon-sm.png" alt="FlightSentry Logo" width={160} height={40} className="h-[42px] w-auto object-contain rounded" />
          <span className="font-bold text-xl tracking-tight sm:hidden">FS</span>
          <span className="hidden sm:inline font-bold text-xl tracking-tight">FlightSentry</span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-4">
          {pendingInboxCount > 0 && (
            <button
              type="button"
              onClick={handleOpenInbox}
              title={`Review ${pendingInboxCount} Inbox item${pendingInboxCount === 1 ? '' : 's'}`}
              className="min-h-[44px] sm:min-h-[38px] flex items-center space-x-1.5 px-3 py-2 rounded-md text-sm font-semibold bg-sky-950/60 hover:bg-sky-900/70 text-sky-200 border border-sky-700/70 shadow-sm transition-colors cursor-pointer"
            >
              <Inbox className="w-4 h-4 text-sky-400" />
              <span className="hidden md:inline">Inbox</span>
              <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-sky-500 text-slate-950">
                {pendingInboxCount}
              </span>
            </button>
          )}
          <Link 
              href="/dashboard" 
              title="Dashboard"
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${pathname.startsWith('/dashboard') ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm' : 'text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-border/60 border border-transparent hover:border-slate-600/70'}`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <Link 
              href={`/settings/${getSettingsLandingTab(hasDataSource)}`} 
              title="Settings"
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${pathname.startsWith('/settings') ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm' : 'text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-border/60 border border-transparent hover:border-slate-600/70'}`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </Link>
          <Link 
              href="/guide" 
              title="Workflow Guide & Help"
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${pathname.startsWith('/guide') || pathname.startsWith('/help') ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm' : 'text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-border/60 border border-transparent hover:border-slate-600/70'}`}
          >
            <HelpCircle className="w-4 h-4" />
            <span className="hidden sm:inline">Guide &amp; Help</span>
          </Link>
          {authEnabled && (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign Out"
              className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-md text-sm font-medium text-gunmetal-muted hover:text-rose-200 hover:bg-rose-950/40 border border-transparent hover:border-rose-800/60 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}