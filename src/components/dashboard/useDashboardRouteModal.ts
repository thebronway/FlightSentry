'use client';

import { useEffect, useMemo, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Flight, Settings } from '@/types';
import { useWizardUrlState } from '@/hooks/useWizardUrlState';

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
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    isOpen: isWizardOpen,
    stepId: wizardStepId,
    openWizard,
    setWizardStep,
    closeWizard,
  } = useWizardUrlState();

  // Support legacy ?emailQueue=1 query param by redirecting cleanly to /dashboard/email-queue
  useEffect(() => {
    if (pathname === '/dashboard' && searchParams.get('emailQueue') === '1') {
      const rawItemId = searchParams.get('queueItemId') || searchParams.get('itemId');
      const parsedItemId = rawItemId ? parseInt(rawItemId, 10) : NaN;
      router.replace(
        !Number.isNaN(parsedItemId) && parsedItemId > 0
          ? `/dashboard/email-queue?itemId=${parsedItemId}`
          : '/dashboard/email-queue'
      );
    }
  }, [pathname, searchParams, router]);

  // Normalize legacy ?onboarding=1 or open first-run wizard via ?wizard=welcome
  useEffect(() => {
    if (!settings || pathname !== '/dashboard') return;
    if (searchParams.get('onboarding') === '1') {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        params.delete('onboarding');
        params.set('wizard', 'welcome');
        const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
      openWizard('welcome', { replace: true });
      return;
    }
    if (settingsSynced && settings.onboardingCompleted === 0 && !isWizardOpen) {
      openWizard('welcome', { replace: true });
    }
  }, [settings, settingsSynced, pathname, searchParams, isWizardOpen, openWizard]);

  // Resolve active routable modal from URL pathname
  const routeModal = useMemo(() => {
    if (pathname === '/dashboard/flights/new') {
      return { type: 'new' as const };
    }
    if (pathname === '/dashboard/email-queue') {
      const rawItemId = searchParams.get('itemId') || searchParams.get('queueItemId');
      const parsedItemId = rawItemId ? parseInt(rawItemId, 10) : NaN;
      return {
        type: 'email-queue' as const,
        highlightedItemId: !Number.isNaN(parsedItemId) && parsedItemId > 0 ? parsedItemId : null,
      };
    }
    const editMatch = pathname.match(/^\/dashboard\/flights\/(\d+)\/edit$/);
    if (editMatch) {
      return { type: 'edit' as const, flightId: Number(editMatch[1]) };
    }
    const historyMatch = pathname.match(/^\/dashboard\/flights\/(\d+)$/);
    if (historyMatch) {
      return { type: 'history' as const, flightId: Number(historyMatch[1]) };
    }
    if (pathname.startsWith('/dashboard/flights/')) {
      return { type: 'invalid' as const };
    }
    return { type: 'none' as const };
  }, [pathname, searchParams]);

  // Redirect to /dashboard if a flight route ID is invalid or no longer exists
  useEffect(() => {
    if (routeModal.type === 'invalid') {
      router.replace('/dashboard');
      return;
    }
    if ((routeModal.type === 'history' || routeModal.type === 'edit') && flightsLoaded) {
      const exists = flights.some(f => f.id === routeModal.flightId);
      if (!exists) {
        router.replace('/dashboard');
      }
    }
  }, [routeModal, flights, flightsLoaded, router]);

  const activeHistoryFlight = useMemo(() => {
    if (routeModal.type !== 'history') return null;
    return flights.find(f => f.id === routeModal.flightId) || null;
  }, [flights, routeModal]);

  const activeEditingFlight = useMemo(() => {
    if (routeModal.type !== 'edit') return null;
    return flights.find(f => f.id === routeModal.flightId) || null;
  }, [flights, routeModal]);

  const isFlightModalOpen =
    routeModal.type === 'new' || (routeModal.type === 'edit' && Boolean(activeEditingFlight));

  const handleCloseRouteModal = useCallback(() => {
    router.push('/dashboard');
  }, [router]);

  const handleShowHistory = useCallback(
    (flight: Flight) => {
      router.push(`/dashboard/flights/${flight.id}`);
    },
    [router]
  );

  const handleEdit = useCallback(
    (flight: Flight) => {
      router.push(`/dashboard/flights/${flight.id}/edit`);
    },
    [router]
  );

  const handleAddNew = useCallback(() => {
    router.push('/dashboard/flights/new');
  }, [router]);

  return {
    routeModal,
    isWizardOpen,
    wizardStepId,
    closeWizard,
    activeHistoryFlight,
    activeEditingFlight,
    isFlightModalOpen,
    handleCloseRouteModal,
    handleOnboardingStepChange: setWizardStep,
    handleShowHistory,
    handleEdit,
    handleAddNew,
  };
}