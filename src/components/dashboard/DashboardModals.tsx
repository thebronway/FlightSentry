'use client';

import { AuthStatusResponse, Flight, ImapAccountPublic, Settings } from '@/types';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import type { PastFlightsSummarySnapshot } from '@/services/settings/serverPreload';
import type { OnboardingStepId } from '@/components/onboarding/types';
import HistoryModal from '@/components/history/HistoryModal';
import FlightModal from '@/components/flightModal/FlightModal';
import ConvertFlightModal, { ConvertPreselectedCandidate } from '@/components/convertModal/ConvertFlightModal';
import DeleteConfirmationModal from '@/components/modals/DeleteConfirmationModal';
import ManualPriceEntryModal from '@/components/history/ManualPriceEntryModal';
import RebookFlightModal from '@/components/history/RebookFlightModal';
import EmailQueueModal from '@/components/emailQueue/EmailQueueModal';
import OnboardingModal from '@/components/onboarding/OnboardingModal';

interface DashboardModalsProps {
  settings: Settings | null;
  activeHistoryFlight: Flight | null;
  activeEditingFlight: Flight | null;
  isFlightModalOpen: boolean;
  manualEntryFlight: Flight | null;
  rebookingFlight: Flight | null;
  convertingFlight: Flight | null;
  convertTargetMode?: 'booked' | 'flight_watch';
  convertCandidate?: ConvertPreselectedCandidate | null;
  deletingFlight: Flight | null;
  isEmailQueueOpen: boolean;
  highlightedQueueItemId: number | null;
  queueRefreshKey: number;
  historyRefreshKey?: number;
  isOnboardingOpen: boolean;
  onboardingStepId: OnboardingStepId;
  initialScraperHealth?: ScraperHealthResponse | null;
  initialImapAccounts?: ImapAccountPublic[];
  initialAuthStatus?: AuthStatusResponse | null;
  initialPastSummary?: PastFlightsSummarySnapshot;
  onCloseRouteModal: () => void;
  onCloseFlightModal?: () => void;
  onRefreshAll: () => void;
  onFlightModalSuccess: (savedFlight?: Flight, isNew?: boolean) => boolean | void;
  onEmailQueueMutated?: () => void;
  onEditFlight: (flight: Flight) => void;
  onOpenConvert: (
    flight: Flight,
    mode?: 'booked' | 'flight_watch',
    candidate?: ConvertPreselectedCandidate | null
  ) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'warning') => void;
  onCloseManualEntry: () => void;
  onCloseRebook: () => void;
  onCloseConvert: () => void;
  onCloseDelete: () => void;
  onSettingsUpdated: (settings: Settings) => void;
  onOnboardingStepChange: (stepId: OnboardingStepId) => void;
  onOnboardingComplete: (updatedSettings?: Settings) => Promise<void> | void;
}

export default function DashboardModals({
  settings,
  activeHistoryFlight,
  activeEditingFlight,
  isFlightModalOpen,
  manualEntryFlight,
  rebookingFlight,
  convertingFlight,
  convertTargetMode = 'booked',
  convertCandidate = null,
  deletingFlight,
  isEmailQueueOpen,
  highlightedQueueItemId,
  queueRefreshKey,
  historyRefreshKey = 0,
  isOnboardingOpen,
  onboardingStepId,
  initialScraperHealth,
  initialImapAccounts,
  initialAuthStatus,
  initialPastSummary,
  onCloseRouteModal,
  onCloseFlightModal,
  onRefreshAll,
  onFlightModalSuccess,
  onEmailQueueMutated,
  onEditFlight,
  onOpenConvert,
  onNotify,
  onCloseManualEntry,
  onCloseRebook,
  onCloseConvert,
  onCloseDelete,
  onSettingsUpdated,
  onOnboardingStepChange,
  onOnboardingComplete,
}: DashboardModalsProps) {
  return (
    <>
      <HistoryModal
        flight={activeHistoryFlight}
        settings={settings}
        isSubModalOpen={Boolean(convertingFlight) || isFlightModalOpen}
        refreshTrigger={historyRefreshKey}
        onClose={onCloseRouteModal}
        onEditFlight={onEditFlight}
        onOpenConvert={onOpenConvert}
        onUpdateFlight={onRefreshAll}
        onNotify={onNotify}
      />

      <ManualPriceEntryModal
        isOpen={Boolean(manualEntryFlight)}
        flight={manualEntryFlight}
        onClose={onCloseManualEntry}
        onSuccess={onRefreshAll}
      />

      <RebookFlightModal
        isOpen={Boolean(rebookingFlight)}
        flight={rebookingFlight}
        onClose={onCloseRebook}
        onSuccess={onRefreshAll}
      />

      <FlightModal
        isOpen={isFlightModalOpen}
        zIndexClass={activeHistoryFlight ? 'z-[60]' : 'z-50'}
        onClose={onCloseFlightModal ?? onCloseRouteModal}
        onSuccess={onFlightModalSuccess}
        onWarning={(msg) => onNotify?.(msg, 'warning')}
        initialFlight={activeEditingFlight}
        settings={settings}
      />

      <ConvertFlightModal
        isOpen={Boolean(convertingFlight)}
        flight={convertingFlight}
        settings={settings}
        zIndexClass={activeHistoryFlight ? 'z-[60]' : 'z-50'}
        initialTargetMode={convertTargetMode}
        initialCandidate={convertCandidate}
        onClose={onCloseConvert}
        onSuccess={onRefreshAll}
      />

      <DeleteConfirmationModal
        isOpen={Boolean(deletingFlight)}
        flight={deletingFlight}
        onClose={onCloseDelete}
        onSuccess={onRefreshAll}
      />

      <EmailQueueModal
        isOpen={isEmailQueueOpen}
        highlightedItemId={highlightedQueueItemId}
        refreshTrigger={queueRefreshKey}
        onClose={onCloseRouteModal}
        onQueueMutated={onEmailQueueMutated ?? onRefreshAll}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        activeStepId={onboardingStepId}
        settings={settings}
        initialScraperHealth={initialScraperHealth}
        initialImapAccounts={initialImapAccounts}
        initialAuthStatus={initialAuthStatus}
        initialPastSummary={initialPastSummary}
        onSettingsUpdated={onSettingsUpdated}
        onBackupRestored={onRefreshAll}
        onStepChange={onOnboardingStepChange}
        onComplete={onOnboardingComplete}
      />
    </>
  );
}