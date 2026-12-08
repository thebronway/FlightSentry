'use client';

import { useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AuthStatusResponse, ImapAccountPublic, Settings } from '@/types';
import { deriveWizardLaunchContext } from '@/hooks/useWizardUrlState';
import type { BackupImportSummary } from '@/services/backup/types';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import type { PastFlightsSummarySnapshot } from '@/services/settings/serverPreload';
import { normalizeStrategyOrder } from '@/utils/settingsHelpers';
import { SettingsTabId } from '@/components/settings/settingsTabs';
import { useToast } from '@/hooks/useToast';
import FloatingToast from '@/components/common/FloatingToast';
import ModalShell from '@/components/common/ModalShell';
import { ONBOARDING_STEPS, OnboardingStepId } from './types';
import OnboardingStepperHeader from './OnboardingStepperHeader';
import { useOnboardingAutoSave } from './useOnboardingAutoSave';
import WelcomeStep from './steps/WelcomeStep';
import RestoreStep from './steps/RestoreStep';
import GeneralStep from './steps/GeneralStep';
import DataSourcesStep from './steps/DataSourcesStep';
import SchedulingStep from './steps/SchedulingStep';
import SearchPreferencesStep from './steps/SearchPreferencesStep';
import NotificationsStep from './steps/NotificationsStep';
import EmailScannerStep from './steps/EmailScannerStep';
import SecurityStep from './steps/SecurityStep';
import CompletionStep from './steps/CompletionStep';

interface Props {
  isOpen: boolean;
  launchContext?: 'dashboard' | 'settings';
  activeStepId?: OnboardingStepId;
  settings: Settings | null;
  initialScraperHealth?: ScraperHealthResponse | null;
  initialImapAccounts?: ImapAccountPublic[];
  initialAuthStatus?: AuthStatusResponse | null;
  initialPastSummary?: PastFlightsSummarySnapshot;
  onSettingsUpdated: (updated: Settings) => void;
  onBackupRestored?: () => void;
  onStepChange?: (stepId: OnboardingStepId) => void;
  onDismiss?: (updatedSettings?: Settings) => Promise<void> | void;
  onNavigateToSettingsTab?: (tab: SettingsTabId) => void;
  onComplete: (updatedSettings?: Settings) => Promise<void> | void;
}

export default function OnboardingModal({
  isOpen,
  launchContext,
  activeStepId,
  settings,
  initialScraperHealth = null,
  initialImapAccounts,
  initialAuthStatus = null,
  initialPastSummary,
  onSettingsUpdated,
  onBackupRestored,
  onStepChange,
  onDismiss,
  onNavigateToSettingsTab,
  onComplete,
}: Props) {
  const pathname = usePathname();
  const resolvedLaunchContext = launchContext ?? deriveWizardLaunchContext(pathname);

  const [cachedScraperHealth, setCachedScraperHealth] = useState<ScraperHealthResponse | null>(
    initialScraperHealth
  );
  const [cachedImapAccounts, setCachedImapAccounts] = useState<ImapAccountPublic[] | undefined>(
    initialImapAccounts
  );
  const [cachedAuthStatus, setCachedAuthStatus] = useState<AuthStatusResponse | null>(
    initialAuthStatus
  );
  const [stepIndex, setStepIndex] = useState(() => {
    if (!activeStepId) return 0;
    const found = ONBOARDING_STEPS.findIndex((s) => s.id === activeStepId);
    return found >= 0 ? found : 0;
  });
  const {
    toast: bannerFeedback,
    showToast: showFeedback,
    dismissToast: dismissFeedback,
    pauseToastTimer: pauseFeedbackTimer,
    resumeToastTimer: resumeFeedbackTimer,
  } = useToast();

  const {
    draftSettings,
    setDraftSettings,
    isNavigating,
    lastPersistedSettingsRef,
    syncFromSettings,
    flushPendingChanges,
    markOnboardingCompleted,
  } = useOnboardingAutoSave({
    isOpen,
    settings,
    onSettingsUpdated,
    showFeedback,
  });

  const wasOpenRef = useRef(false);
  const prevActiveStepIdRef = useRef<OnboardingStepId | undefined>(activeStepId);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeStepId && activeStepId !== prevActiveStepIdRef.current) {
      const found = ONBOARDING_STEPS.findIndex((s) => s.id === activeStepId);
      if (found >= 0) {
        setStepIndex(found);
      }
    }
    prevActiveStepIdRef.current = activeStepId;
  }, [activeStepId]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const initialIdx = activeStepId
        ? Math.max(0, ONBOARDING_STEPS.findIndex((s) => s.id === activeStepId))
        : 0;
      setStepIndex(initialIdx);
      prevActiveStepIdRef.current = activeStepId;
      dismissFeedback();
      syncFromSettings(settings);
    } else if (isOpen && !draftSettings && settings) {
      syncFromSettings(settings);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, activeStepId, settings, draftSettings, dismissFeedback, syncFromSettings]);

  // Synchronously reset scroll position to top before paint when opening or switching steps
  useLayoutEffect(() => {
    if (!isOpen) return;
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [stepIndex, isOpen]);

  const handleFinishAndClose = useCallback(async () => {
    if (!draftSettings || isNavigating) return;
    const finalized = await markOnboardingCompleted();
    await onComplete(finalized);
  }, [draftSettings, isNavigating, markOnboardingCompleted, onComplete]);

  const handleDismiss = useCallback(async () => {
    if (!draftSettings || isNavigating) return;
    if (resolvedLaunchContext === 'settings') {
      await flushPendingChanges();
      const latest = lastPersistedSettingsRef.current ?? draftSettings;
      if (onDismiss) {
        await onDismiss(latest);
      } else {
        await onComplete(latest);
      }
      return;
    }
    const finalized = await markOnboardingCompleted();
    if (onDismiss) {
      await onDismiss(finalized);
    } else {
      await onComplete(finalized);
    }
  }, [draftSettings, isNavigating, resolvedLaunchContext, flushPendingChanges, markOnboardingCompleted, onDismiss, onComplete]);

  const handleJumpToSettingsTab = useCallback(
    async (tab: SettingsTabId) => {
      if (isNavigating) return;
      await flushPendingChanges();
      if (onNavigateToSettingsTab) {
        onNavigateToSettingsTab(tab);
      }
    },
    [isNavigating, flushPendingChanges, onNavigateToSettingsTab]
  );

  if (!isOpen || !draftSettings) return null;

  const currentStep = ONBOARDING_STEPS[stepIndex] || ONBOARDING_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === ONBOARDING_STEPS.length - 1;

  const navigateToStepIndex = (targetIdx: number) => {
    const clamped = Math.min(ONBOARDING_STEPS.length - 1, Math.max(0, targetIdx));
    setStepIndex(clamped);
    const targetStep = ONBOARDING_STEPS[clamped];
    if (targetStep && onStepChange) {
      onStepChange(targetStep.id);
    }
  };

  const goNext = async () => {
    dismissFeedback();
    if (isLastStep) {
      await handleFinishAndClose();
      return;
    }
    const ok = await flushPendingChanges();
    if (ok) {
      navigateToStepIndex(stepIndex + 1);
    }
  };

  const goBack = async () => {
    dismissFeedback();
    const ok = await flushPendingChanges();
    if (ok) {
      navigateToStepIndex(stepIndex - 1);
    }
  };

  const handleSelectStep = async (targetIdx: number) => {
    if (targetIdx === stepIndex) return;
    dismissFeedback();
    const ok = await flushPendingChanges();
    if (ok) {
      navigateToStepIndex(targetIdx);
    }
  };

  const handleBackupImported = (updatedSettings: Settings, summary: BackupImportSummary) => {
    const normalized: Settings = {
      ...updatedSettings,
      dataSourceStrategy: normalizeStrategyOrder(updatedSettings.dataSourceStrategy),
    };
    syncFromSettings(normalized);
    onSettingsUpdated(normalized);
    setCachedScraperHealth(null);

    if (summary.imapAccountsImported > 0) {
      fetch('/api/email-scanner/accounts', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.accounts)) {
            setCachedImapAccounts(data.accounts);
          }
        })
        .catch(() => {});
    }

    onBackupRestored?.();
  };

  const renderStepContent = (stepId: OnboardingStepId) => {
    const sharedProps = {
      settings: draftSettings,
      onChange: setDraftSettings,
    };

    switch (stepId) {
      case 'welcome':
        return <WelcomeStep />;
      case 'restore':
        return (
          <RestoreStep
            onImported={handleBackupImported}
            onJumpToSummary={() => void handleSelectStep(ONBOARDING_STEPS.length - 1)}
            onNotify={showFeedback}
          />
        );
      case 'general':
        return <GeneralStep {...sharedProps} />;
      case 'data-sources':
        return (
          <DataSourcesStep
            {...sharedProps}
            initialScraperHealth={cachedScraperHealth}
            onScraperHealthUpdated={setCachedScraperHealth}
            onNotify={showFeedback}
          />
        );
      case 'scheduling':
        return (
          <SchedulingStep
            {...sharedProps}
            initialPastSummary={initialPastSummary}
            onNotify={showFeedback}
          />
        );
      case 'search-preferences':
        return <SearchPreferencesStep {...sharedProps} />;
      case 'notifications':
        return <NotificationsStep {...sharedProps} onNotify={showFeedback} />;
      case 'email-scanner':
        return (
          <EmailScannerStep
            {...sharedProps}
            initialAccounts={cachedImapAccounts}
            onAccountsChange={setCachedImapAccounts}
          />
        );
      case 'security':
        return (
          <SecurityStep
            initialAuthStatus={cachedAuthStatus}
            onAuthStatusChange={setCachedAuthStatus}
            onNotify={showFeedback}
          />
        );
      case 'summary':
        return (
          <CompletionStep
            settings={draftSettings}
            initialAuthStatus={cachedAuthStatus}
            initialImapCount={cachedImapAccounts?.length}
            onFinish={() => void markOnboardingCompleted()}
            onNavigateToSettingsTab={
              onNavigateToSettingsTab ? (tab) => void handleJumpToSettingsTab(tab) : undefined
            }
          />
        );
    }
  };

  const dismissLabelDesktop =
    resolvedLaunchContext === 'settings' ? 'Back to Settings' : 'Set up in Settings later';
  const dismissLabelMobile =
    resolvedLaunchContext === 'settings' ? 'Back' : 'Set up later';

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={() => void handleDismiss()}
        tier="tier3"
        ariaLabelledBy="onboarding-modal-title"
        disableEscape={isNavigating}
      >
          <OnboardingStepperHeader
            isOpen={isOpen}
            stepIndex={stepIndex}
            currentStep={currentStep}
            isLastStep={isLastStep}
            isNavigating={isNavigating}
            launchContext={resolvedLaunchContext}
            dismissLabelDesktop={dismissLabelDesktop}
            onDismiss={() => void handleDismiss()}
            onSelectStep={(idx) => void handleSelectStep(idx)}
            onMarkCompleted={() => void markOnboardingCompleted()}
            onNavigateToSettingsTab={
              onNavigateToSettingsTab ? (tab) => void handleJumpToSettingsTab(tab) : undefined
            }
          />

          {/* Scrollable Step Body */}
          <div
            ref={bodyScrollRef}
            className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [overflow-anchor:none] p-4 sm:p-6 space-y-5 min-h-0"
          >
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-gunmetal-canvas/50 border border-gunmetal-border/80 rounded-xl p-3.5">
              {currentStep.subtitle}
            </p>

            <div key={currentStep.id}>{renderStepContent(currentStep.id)}</div>
          </div>

          {/* Sticky Footer */}
          <div className="bg-gunmetal-card border-t border-gunmetal-border px-4 sm:px-6 pt-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 z-20 flex-shrink-0">
            <div className="flex items-center justify-between sm:justify-start gap-3">
              {!isFirstStep && (
                <button
                  type="button"
                  disabled={isNavigating}
                  onClick={() => void goBack()}
                  className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-semibold text-slate-200 bg-gunmetal-canvas border border-gunmetal-border hover:bg-gunmetal-border rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
              )}

              <span className="text-[11px] text-gunmetal-muted">
                All changes auto-save · Editable anytime in Settings
              </span>

              <button
                type="button"
                disabled={isNavigating}
                onClick={() => void handleDismiss()}
                className="sm:hidden min-h-[44px] px-3 py-1.5 text-xs font-semibold text-gunmetal-muted hover:text-slate-100 bg-gunmetal-canvas border border-gunmetal-border rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                {dismissLabelMobile}
              </button>
            </div>

            <button
              type="button"
              disabled={isNavigating}
              onClick={() => void goNext()}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-colors bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
            >
              <span>
                {isNavigating
                  ? 'Saving...'
                  : isFirstStep
                  ? 'Start Guided Setup'
                  : isLastStep
                  ? 'Finish & Open Dashboard'
                  : 'Continue'}
              </span>
              {!isLastStep && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </ModalShell>

      <FloatingToast
        toast={bannerFeedback}
        onDismiss={dismissFeedback}
        onPause={pauseFeedbackTimer}
        onResume={resumeFeedbackTimer}
      />
    </>
  );
}