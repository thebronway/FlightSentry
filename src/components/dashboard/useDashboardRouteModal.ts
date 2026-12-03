'use client';

import { useEffect, useMemo, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Flight, Settings } from '@/types';
import { isValidOnboardingStep, OnboardingStepId } from '@/components/onboarding/types';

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

  const isOnboardingRoute =
    pathname === '/dashboard/onboarding' || pathname.startsWith('/dashboard/onboarding/');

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

  // Redirect first-run instances or ?onboarding=1 to the routable /dashboard/onboarding wizard
  useEffect(() => {
    if (!settings || pathname !== '/dashboard') return;
    if (searchParams.get('onboarding') === '1') {
      router.replace('/dashboard/onboarding');
      return;
    }
    if (settingsSynced && settings.onboardingCompleted === 0) {
      router.replace('/dashboard/onboarding');
    }
  }, [settings, settingsSynced, pathname, searchParams, router]);

  // Resolve active routable modal from URL pathname
  const routeModal = useMemo(() => {
    if (pathname === '/dashboard/onboarding') {
      return { type: 'onboarding' as const, stepId: 'welcome' as OnboardingStepId };
    }
    const onboardingMatch = pathname.match(/^\/dashboard\/onboarding\/([^/]+)$/);
    if (onboardingMatch) {
      const candidate = onboardingMatch[1];
      if (!isValidOnboardingStep(candidate)) {
        return { type: 'invalid-onboarding' as const };
      }
      return { type: 'onboarding' as const, stepId: candidate };
    }
    if (pathname.startsWith('/dashboard/onboarding/')) {
      return { type: 'invalid-onboarding' as const };
    }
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
    if (routeModal.type === 'invalid-onboarding') {
      router.replace('/dashboard/onboarding');
      return;
    }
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

  const handleOnboardingStepChange = useCallback(
    (stepId: OnboardingStepId) => {
      router.push(
        stepId === 'welcome' ? '/dashboard/onboarding' : `/dashboard/onboarding/${stepId}`
      );
    },
    [router]
  );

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
    isOnboardingRoute,
    activeHistoryFlight,
    activeEditingFlight,
    isFlightModalOpen,
    handleCloseRouteModal,
    handleOnboardingStepChange,
    handleShowHistory,
    handleEdit,
    handleAddNew,
  };
}