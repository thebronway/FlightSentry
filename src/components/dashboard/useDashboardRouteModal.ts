'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Flight, Settings } from '@/types';
import { isPointsCurrency } from '@/utils/format';
import { useWizardUrlState } from '@/hooks/useWizardUrlState';

export function shouldAutoOpenHistoryForNewFlight(
  flight: Pick<Flight, 'isManual' | 'currency'>,
  settings?: Pick<Settings, 'autoOpenHistoryOnAddAutomated' | 'autoOpenHistoryOnAddManual'> | null
): boolean {
  const isManualOrPoints = flight.isManual === 1 || isPointsCurrency(flight.currency);
  if (isManualOrPoints) {
    return (settings?.autoOpenHistoryOnAddManual ?? 1) === 1;
  }
  return (settings?.autoOpenHistoryOnAddAutomated ?? 1) === 1;
}

export const DASHBOARD_URL_CHANGE_EVENT = 'flightsentry:dashboard-url-change';
export const INBOX_PATH = '/dashboard/inbox';
/** The Inbox was called the Email Queue before v1.1.14; links in older notifications still use this path. */
export const LEGACY_EMAIL_QUEUE_PATH = '/dashboard/email-queue';

export function inboxUrl(itemId?: number | null): string {
  return itemId ? `${INBOX_PATH}?itemId=${itemId}` : INBOX_PATH;
}

export type DashboardRouteModalState =
  | { type: 'none' }
  | { type: 'new' }
  | { type: 'inbox'; highlightedItemId: number | null }
  | { type: 'edit'; flightId: number; returnToHistory?: boolean }
  | { type: 'history'; flightId: number }
  | { type: 'invalid' };

export function parseDashboardRouteModal(
  pathname: string,
  search?: string | URLSearchParams | null
): DashboardRouteModalState {
  if (pathname === '/dashboard/flights/new') {
    return { type: 'new' };
  }
  if (pathname === INBOX_PATH || pathname === LEGACY_EMAIL_QUEUE_PATH) {
    const params =
      search instanceof URLSearchParams
        ? search
        : new URLSearchParams(search && search.startsWith('?') ? search.slice(1) : search || '');
    const rawItemId = params.get('itemId') || params.get('queueItemId');
    const parsedItemId = rawItemId && /^\d+$/.test(rawItemId) ? parseInt(rawItemId, 10) : NaN;
    return {
      type: 'inbox',
      highlightedItemId: !Number.isNaN(parsedItemId) && parsedItemId > 0 ? parsedItemId : null,
    };
  }
  const editMatch = pathname.match(/^\/dashboard\/flights\/(\d+)\/edit$/);
  if (editMatch) {
    const id = Number(editMatch[1]);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { type: 'invalid' };
    }
    const params =
      search instanceof URLSearchParams
        ? search
        : new URLSearchParams(search && search.startsWith('?') ? search.slice(1) : search || '');
    const returnToHistory = params.get('from') === 'history';
    return returnToHistory
      ? { type: 'edit', flightId: id, returnToHistory: true }
      : { type: 'edit', flightId: id };
  }
  const historyMatch = pathname.match(/^\/dashboard\/flights\/(\d+)$/);
  if (historyMatch) {
    const id = Number(historyMatch[1]);
    return Number.isSafeInteger(id) && id > 0 ? { type: 'history', flightId: id } : { type: 'invalid' };
  }
  if (pathname.startsWith('/dashboard/flights/')) {
    return { type: 'invalid' };
  }
  return { type: 'none' };
}

export function navigateDashboardModalUrl(
  targetUrl: string,
  options?: { replace?: boolean }
): void {
  if (typeof window === 'undefined') return;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (currentUrl === targetUrl) return;
  if (options?.replace) {
    window.history.replaceState(null, '', targetUrl);
  } else {
    window.history.pushState(null, '', targetUrl);
  }
  window.dispatchEvent(new Event(DASHBOARD_URL_CHANGE_EVENT));
}

interface UseDashboardRouteModalParams {
  flights: Flight[];
  flightsLoaded: boolean;
  settings: Settings | null;
  settingsSynced: boolean;
}

export function useDashboardRouteModal({
  flights,
  flightsLoaded,
  settings,
  settingsSynced,
}: UseDashboardRouteModalParams) {
  const nextPathname = usePathname();
  const nextSearchParams = useSearchParams();
  const nextSearchKey = nextSearchParams.toString();

  const [urlSnapshot, setUrlSnapshot] = useState<{ pathname: string; search: string }>(() => ({
    pathname: nextPathname || '/dashboard',
    search: nextSearchKey ? `?${nextSearchKey}` : '',
  }));

  const {
    isOpen: isWizardOpen,
    stepId: wizardStepId,
    openWizard,
    setWizardStep,
    closeWizard,
  } = useWizardUrlState();

  // Sync from Next.js navigation (e.g. clicking Dashboard link in Navbar from /settings or /guide)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentPathname = window.location.pathname;
    const currentSearch = window.location.search;
    setUrlSnapshot((prev) =>
      prev.pathname === currentPathname && prev.search === currentSearch
        ? prev
        : { pathname: currentPathname, search: currentSearch }
    );
  }, [nextPathname, nextSearchKey]);

  // Sync from client-instant pushState / replaceState and browser Back/Forward popstate
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const currentPathname = window.location.pathname;
      const currentSearch = window.location.search;
      setUrlSnapshot((prev) =>
        prev.pathname === currentPathname && prev.search === currentSearch
          ? prev
          : { pathname: currentPathname, search: currentSearch }
      );
    };

    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener(DASHBOARD_URL_CHANGE_EVENT, syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener(DASHBOARD_URL_CHANGE_EVENT, syncFromLocation);
    };
  }, []);

  const { pathname, search } = urlSnapshot;

  // Support the legacy ?emailQueue=1 query param and /dashboard/email-queue path by redirecting to the Inbox
  useEffect(() => {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    if (
      (pathname === '/dashboard' && params.get('emailQueue') === '1') ||
      pathname === LEGACY_EMAIL_QUEUE_PATH
    ) {
      const rawItemId = params.get('queueItemId') || params.get('itemId');
      const parsedItemId = rawItemId && /^\d+$/.test(rawItemId) ? parseInt(rawItemId, 10) : NaN;
      navigateDashboardModalUrl(inboxUrl(!Number.isNaN(parsedItemId) && parsedItemId > 0 ? parsedItemId : null), {
        replace: true,
      });
    }
  }, [pathname, search]);

  // Normalize legacy ?onboarding=1 or open first-run wizard via ?wizard=welcome
  useEffect(() => {
    if (!settings || pathname !== '/dashboard') return;
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    if (params.get('onboarding') === '1') {
      if (typeof window !== 'undefined') {
        const nextParams = new URLSearchParams(window.location.search);
        nextParams.delete('onboarding');
        nextParams.set('wizard', 'welcome');
        const nextUrl = `${window.location.pathname}?${nextParams.toString()}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
      openWizard('welcome', { replace: true });
      return;
    }
    if (settingsSynced && settings.onboardingCompleted === 0 && !isWizardOpen) {
      openWizard('welcome', { replace: true });
    }
  }, [settings, settingsSynced, pathname, search, isWizardOpen, openWizard]);

  // Resolve active routable modal from URL pathname
  const routeModal = useMemo(
    () => parseDashboardRouteModal(pathname, search),
    [pathname, search]
  );

  // Redirect to /dashboard client-side if a flight route ID is invalid or no longer exists
  useEffect(() => {
    if (routeModal.type === 'invalid') {
      navigateDashboardModalUrl('/dashboard', { replace: true });
      return;
    }
    if ((routeModal.type === 'history' || routeModal.type === 'edit') && flightsLoaded) {
      const exists = flights.some(f => f.id === routeModal.flightId);
      if (!exists) {
        navigateDashboardModalUrl('/dashboard', { replace: true });
      }
    }
  }, [routeModal, flights, flightsLoaded]);

  const activeHistoryFlight = useMemo(() => {
    if (routeModal.type === 'history') {
      return flights.find(f => f.id === routeModal.flightId) || null;
    }
    if (routeModal.type === 'edit' && routeModal.returnToHistory) {
      return flights.find(f => f.id === routeModal.flightId) || null;
    }
    return null;
  }, [flights, routeModal]);

  const activeEditingFlight = useMemo(() => {
    if (routeModal.type !== 'edit') return null;
    return flights.find(f => f.id === routeModal.flightId) || null;
  }, [flights, routeModal]);

  const isFlightModalOpen =
    routeModal.type === 'new' || (routeModal.type === 'edit' && Boolean(activeEditingFlight));

  const handleCloseRouteModal = useCallback(() => {
    navigateDashboardModalUrl('/dashboard');
  }, []);

  const handleCloseFlightModal = useCallback(() => {
    if (routeModal.type === 'edit' && routeModal.returnToHistory) {
      navigateDashboardModalUrl(`/dashboard/flights/${routeModal.flightId}`, { replace: true });
      return;
    }
    navigateDashboardModalUrl('/dashboard');
  }, [routeModal]);

  const handleShowHistory = useCallback((flight: Flight) => {
    navigateDashboardModalUrl(`/dashboard/flights/${flight.id}`);
  }, []);

  const handleEdit = useCallback((flight: Flight) => {
    navigateDashboardModalUrl(`/dashboard/flights/${flight.id}/edit`);
  }, []);

  const handleEditFromHistory = useCallback((flight: Flight) => {
    navigateDashboardModalUrl(`/dashboard/flights/${flight.id}/edit?from=history`);
  }, []);

  const handleAddNew = useCallback(() => {
    navigateDashboardModalUrl('/dashboard/flights/new');
  }, []);

  return {
    routeModal,
    isWizardOpen,
    wizardStepId,
    closeWizard,
    activeHistoryFlight,
    activeEditingFlight,
    isFlightModalOpen,
    handleCloseRouteModal,
    handleCloseFlightModal,
    handleOnboardingStepChange: setWizardStep,
    handleShowHistory,
    handleEdit,
    handleEditFromHistory,
    handleAddNew,
  };
}