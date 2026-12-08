'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { isValidOnboardingStep, OnboardingStepId } from '@/components/onboarding/types';

export const WIZARD_QUERY_PARAM = 'wizard';
export const DEFAULT_WIZARD_STEP: OnboardingStepId = 'welcome';

export type WizardLaunchContext = 'dashboard' | 'settings';

export interface ParsedWizardUrlState {
  isOpen: boolean;
  stepId: OnboardingStepId;
  needsCanonicalize: boolean;
}

export function deriveWizardLaunchContext(pathname?: string | null): WizardLaunchContext {
  if (pathname && pathname.startsWith('/settings')) {
    return 'settings';
  }
  return 'dashboard';
}

export function parseWizardStepFromSearch(
  search?: string | URLSearchParams | null
): ParsedWizardUrlState {
  if (!search) {
    return { isOpen: false, stepId: DEFAULT_WIZARD_STEP, needsCanonicalize: false };
  }

  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  if (!params.has(WIZARD_QUERY_PARAM)) {
    return { isOpen: false, stepId: DEFAULT_WIZARD_STEP, needsCanonicalize: false };
  }

  const raw = params.get(WIZARD_QUERY_PARAM) ?? '';
  const normalized = raw.trim().toLowerCase();

  if (isValidOnboardingStep(normalized)) {
    return {
      isOpen: true,
      stepId: normalized,
      needsCanonicalize: raw !== normalized,
    };
  }

  return {
    isOpen: true,
    stepId: DEFAULT_WIZARD_STEP,
    needsCanonicalize: true,
  };
}

export function buildWizardUrl(
  pathname: string,
  currentSearch: string,
  stepId: OnboardingStepId | null,
  hash = ''
): string {
  const params = new URLSearchParams(
    currentSearch.startsWith('?') ? currentSearch.slice(1) : currentSearch
  );

  if (stepId === null) {
    params.delete(WIZARD_QUERY_PARAM);
  } else {
    params.set(WIZARD_QUERY_PARAM, stepId);
  }

  const queryString = params.toString();
  return `${pathname}${queryString ? `?${queryString}` : ''}${hash}`;
}

export function useWizardUrlState() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  const [state, setState] = useState<{ isOpen: boolean; stepId: OnboardingStepId }>(() => {
    const parsed = parseWizardStepFromSearch(searchKey);
    return { isOpen: parsed.isOpen, stepId: parsed.stepId };
  });

  const launchContext = deriveWizardLaunchContext(pathname);

  useEffect(() => {
    const rawSearch =
      typeof window !== 'undefined' ? window.location.search : searchKey;
    const parsed = parseWizardStepFromSearch(rawSearch);

    setState((prev) =>
      prev.isOpen === parsed.isOpen && prev.stepId === parsed.stepId
        ? prev
        : { isOpen: parsed.isOpen, stepId: parsed.stepId }
    );

    if (parsed.isOpen && parsed.needsCanonicalize && typeof window !== 'undefined') {
      const nextUrl = buildWizardUrl(
        window.location.pathname,
        window.location.search,
        parsed.stepId,
        window.location.hash
      );
      window.history.replaceState(null, '', nextUrl);
    }
  }, [pathname, searchKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const parsed = parseWizardStepFromSearch(window.location.search);
      setState((prev) =>
        prev.isOpen === parsed.isOpen && prev.stepId === parsed.stepId
          ? prev
          : { isOpen: parsed.isOpen, stepId: parsed.stepId }
      );
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const updateWizardUrl = useCallback(
    (stepId: OnboardingStepId | null, options?: { replace?: boolean }) => {
      if (typeof window === 'undefined') return;
      const nextUrl = buildWizardUrl(
        window.location.pathname,
        window.location.search,
        stepId,
        window.location.hash
      );
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl === currentUrl) return;

      if (options?.replace) {
        window.history.replaceState(null, '', nextUrl);
      } else {
        window.history.pushState(null, '', nextUrl);
      }
    },
    []
  );

  const openWizard = useCallback(
    (stepId: OnboardingStepId = DEFAULT_WIZARD_STEP, options?: { replace?: boolean }) => {
      const resolvedStep = isValidOnboardingStep(stepId) ? stepId : DEFAULT_WIZARD_STEP;
      setState({ isOpen: true, stepId: resolvedStep });
      updateWizardUrl(resolvedStep, options);
    },
    [updateWizardUrl]
  );

  const setWizardStep = useCallback(
    (stepId: OnboardingStepId, options?: { replace?: boolean }) => {
      const resolvedStep = isValidOnboardingStep(stepId) ? stepId : DEFAULT_WIZARD_STEP;
      setState({ isOpen: true, stepId: resolvedStep });
      updateWizardUrl(resolvedStep, options);
    },
    [updateWizardUrl]
  );

  const closeWizard = useCallback(
    (options?: { replace?: boolean }) => {
      setState({ isOpen: false, stepId: DEFAULT_WIZARD_STEP });
      updateWizardUrl(null, options);
    },
    [updateWizardUrl]
  );

  return {
    isOpen: state.isOpen,
    stepId: state.stepId,
    launchContext,
    openWizard,
    setWizardStep,
    closeWizard,
  };
}