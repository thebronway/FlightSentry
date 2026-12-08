'use client';

import { AuthStatusResponse, Flight, ImapAccountPublic, Settings } from '@/types';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import type { PastFlightsSummarySnapshot } from '@/services/settings/serverPreload';
import type { OnboardingStepId } from '@/components/onboarding/types';
import HistoryModal from '@/components/history/HistoryModal';
import FlightModal from '@/components/flightModal/FlightModal';
import ConvertFlightModal from '@/components/convertModal/ConvertFlightModal';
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
  deletingFlight: Flight | null;
  isEmailQueueOpen: boolean;
  highlightedQueueItemId: number | null;
  queueRefreshKey: number;
  isOnboardingOpen: boolean;
  onboardingStepId: OnboardingStepId;
  initialScraperHealth?: ScraperHealthResponse | null;
  initialImapAccounts?: ImapAccountPublic[];
  initialAuthStatus?: AuthStatusResponse | null;
  initialPastSummary?: PastFlightsSummarySnapshot;
  onCloseRouteModal: () => void;
  onRefreshAll: () => void;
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
  deletingFlight,
  isEmailQueueOpen,
  highlightedQueueItemId,
  queueRefreshKey,
  isOnboardingOpen,
  onboardingStepId,
  initialScraperHealth,
  initialImapAccounts,
  initialAuthStatus,
  initialPastSummary,
  onCloseRouteModal,
  onRefreshAll,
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
        onClose={onCloseRouteModal}
        onUpdateFlight={onRefreshAll}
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
        onClose={onCloseRouteModal}
        onSuccess={onRefreshAll}
        initialFlight={activeEditingFlight}
        settings={settings}
      />

      <ConvertFlightModal
        isOpen={Boolean(convertingFlight)}
        flight={convertingFlight}
        settings={settings}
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
        onQueueMutated={onRefreshAll}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        launchContext="dashboard"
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