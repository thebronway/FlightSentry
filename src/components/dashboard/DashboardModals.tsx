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
import InboxModal from '@/components/inbox/InboxModal';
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
  isInboxOpen: boolean;
  highlightedInboxItemId: number | null;
  inboxRefreshKey: number;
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
  onInboxMutated?: () => void;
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
  onDeleteFlight?: (flight: Flight) => void;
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
  isInboxOpen,
  highlightedInboxItemId,
  inboxRefreshKey,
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
  onInboxMutated,
  onEditFlight,
  onOpenConvert,
  onNotify,
  onCloseManualEntry,
  onCloseRebook,
  onCloseConvert,
  onCloseDelete,
  onDeleteFlight,
  onSettingsUpdated,
  onOnboardingStepChange,
  onOnboardingComplete,
}: DashboardModalsProps) {
  return (
    <>
      <HistoryModal
        flight={activeHistoryFlight}
        settings={settings}
        isSubModalOpen={Boolean(convertingFlight) || isFlightModalOpen || Boolean(deletingFlight)}
        refreshTrigger={historyRefreshKey}
        onClose={onCloseRouteModal}
        onEditFlight={onEditFlight}
        onOpenConvert={onOpenConvert}
        onUpdateFlight={onRefreshAll}
        onDeleteFlight={onDeleteFlight}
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
        zIndexClass={activeHistoryFlight ? 'z-[60]' : 'z-50'}
        onClose={onCloseDelete}
        onSuccess={() => {
          onRefreshAll();
          if (activeHistoryFlight && activeHistoryFlight.id === deletingFlight?.id) onCloseRouteModal();
        }}
      />

      <InboxModal
        isOpen={isInboxOpen}
        highlightedItemId={highlightedInboxItemId}
        refreshTrigger={inboxRefreshKey}
        settings={settings}
        onClose={onCloseRouteModal}
        onQueueMutated={onInboxMutated ?? onRefreshAll}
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