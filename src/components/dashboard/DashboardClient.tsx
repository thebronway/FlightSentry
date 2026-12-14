'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AuthStatusResponse, Flight, ImapAccountPublic, Settings } from '@/types';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import type { PastFlightsSummarySnapshot } from '@/services/settings/serverPreload';
import FlightCard from '@/components/flightCardShared/FlightCard';
import FlightCardCondensed from '@/components/flightCardCondensed/FlightCardCondensed';
import QuotaRibbon from '@/components/quotaRibbon/QuotaRibbon';
import { ChevronRight, AlertTriangle, Play } from 'lucide-react';
import { getDataSourceStatus } from '@/utils/dataSourceStatus';
import { isBookedFlight } from '@/utils/flightHelpers';
import { formatDegradedFiltersSummary, parseDegradedFilters } from '@/utils/degradedFilters';
import { useToast } from '@/hooks/useToast';
import FloatingToast from '@/components/common/FloatingToast';
import { isAnyModalOpen } from '@/components/common/modalState';
import type { ConvertPreselectedCandidate } from '@/components/convertModal/ConvertFlightModal';
import DashboardToolbar, { FilterOption, SortOption, ViewMode } from './DashboardToolbar';
import DashboardModals from './DashboardModals';
import { useDashboardPreferences } from './useDashboardPreferences';
import { navigateDashboardModalUrl, shouldAutoOpenHistoryForNewFlight, useDashboardRouteModal } from './useDashboardRouteModal';

interface DashboardClientProps {
  children?: React.ReactNode;
  initialSettings?: Settings | null;
  initialFlights?: Flight[];
  initialScraperHealth?: ScraperHealthResponse | null;
  initialImapAccounts?: ImapAccountPublic[];
  initialAuthStatus?: AuthStatusResponse | null;
  initialPastSummary?: PastFlightsSummarySnapshot;
  initialViewMode?: ViewMode;
  initialFilterBy?: FilterOption;
  initialSortBy?: SortOption;
  initialQuotaCollapsed?: boolean;
}

export default function DashboardClient({
  children,
  initialSettings = null,
  initialFlights,
  initialScraperHealth = null,
  initialImapAccounts,
  initialAuthStatus = null,
  initialPastSummary,
  initialViewMode,
  initialFilterBy,
  initialSortBy,
  initialQuotaCollapsed,
}: DashboardClientProps) {
  const [flights, setFlights] = useState<Flight[]>(initialFlights ?? []);
  const [flightsLoaded, setFlightsLoaded] = useState<boolean>(initialFlights !== undefined);
  const [settings, setSettings] = useState<Settings | null>(initialSettings);
  const [settingsSynced, setSettingsSynced] = useState<boolean>(Boolean(initialSettings));
  const [convertingFlight, setConvertingFlight] = useState<Flight | null>(null);
  const [convertTargetMode, setConvertTargetMode] = useState<'booked' | 'flight_watch'>('booked');
  const [convertCandidate, setConvertCandidate] = useState<ConvertPreselectedCandidate | null>(null);
  const [deletingFlight, setDeletingFlight] = useState<Flight | null>(null);

  const handleOpenConvertModal = useCallback(
    (
      targetFlight: Flight,
      mode: 'booked' | 'flight_watch' = 'booked',
      candidate: ConvertPreselectedCandidate | null = null
    ) => {
      setConvertTargetMode(mode);
      setConvertCandidate(candidate);
      setConvertingFlight(targetFlight);
    },
    []
  );

  const handleCardConvertToBooked = useCallback(
    (targetFlight: Flight) => {
      handleOpenConvertModal(targetFlight, 'booked', null);
    },
    [handleOpenConvertModal]
  );

  const handleCloseConvertModal = useCallback(() => {
    setConvertingFlight(null);
    setConvertCandidate(null);
    setConvertTargetMode('booked');
  }, []);
  const [manualEntryFlight, setManualEntryFlight] = useState<Flight | null>(null);
  const [rebookingFlight, setRebookingFlight] = useState<Flight | null>(null);
  const {
    viewMode,
    sortBy,
    filterBy,
    handleFilterChange,
    handleSortChange,
    handleViewModeChange,
  } = useDashboardPreferences({ initialViewMode, initialFilterBy, initialSortBy });
  const [quotaRefreshTrigger, setQuotaRefreshTrigger] = useState(0);
  const [showPastFlights, setShowPastFlights] = useState(false);
  const [queueRefreshKey, setQueueRefreshKey] = useState(0);
  const {
    toast: actionToast,
    showToast: showActionToast,
    dismissToast: dismissActionToast,
    pauseToastTimer: pauseActionToastTimer,
    resumeToastTimer: resumeActionToastTimer,
  } = useToast();

  const showActionError = useCallback(
    (message: string) => {
      showActionToast(message, 'error');
    },
    [showActionToast]
  );

  const showActionWarning = useCallback(
    (message: string) => {
      showActionToast(message, 'warning');
    },
    [showActionToast]
  );

  const fetchFlights = useCallback(async () => {
    try {
      const res = await fetch('/api/flights', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (res.ok) {
        const nextFlights: Flight[] = await res.json();
        setFlights(prev => {
          if (prev.length !== nextFlights.length) return nextFlights;
          for (let i = 0; i < prev.length; i++) {
            const a = prev[i];
            const b = nextFlights[i];
            if (
              a.id !== b.id ||
              a.updatedAt !== b.updatedAt ||
              a.currentPrice !== b.currentPrice ||
              a.status !== b.status ||
              a.isPaused !== b.isPaused ||
              a.searchMode !== b.searchMode ||
              a.ignoredItineraries !== b.ignoredItineraries ||
              a.latestDegradedFilters !== b.latestDegradedFilters ||
              a.latestStandardFareEstimated !== b.latestStandardFareEstimated ||
              a.passengers !== b.passengers ||
              a.carryOnBags !== b.carryOnBags ||
              a.checkedBags !== b.checkedBags ||
              a.purchasePrice !== b.purchasePrice ||
              a.nonFareExtrasAmount !== b.nonFareExtrasAmount
            ) {
              return nextFlights;
            }
          }
          return prev;
        });
      }
    } finally {
      setFlightsLoaded(true);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (res.ok) {
        const data: Settings = await res.json();
        setSettings(prev => {
          if (!prev) return data;
          const keys = Object.keys(data) as Array<keyof Settings>;
          for (const k of keys) {
            if (prev[k] !== data[k]) return data;
          }
          return prev;
        });
      }
    } finally {
      setSettingsSynced(true);
    }
  }, []);

  const handleRefreshAll = useCallback(() => {
    void fetchFlights();
    void fetchSettings();
    setQuotaRefreshTrigger(prev => prev + 1);
  }, [fetchFlights, fetchSettings]);

  const handleFlightModalSuccess = useCallback(
    (savedFlight?: Flight, isNew?: boolean): boolean => {
      if (isNew && savedFlight && typeof savedFlight.id === 'number' && savedFlight.id > 0) {
        setFlights(prev =>
          prev.some(f => f.id === savedFlight.id) ? prev : [...prev, savedFlight]
        );
        const degraded = parseDegradedFilters(savedFlight.latestDegradedFilters);
        if (degraded.length > 0) {
          showActionToast(
            `Filter warning: ${formatDegradedFiltersSummary(degraded)}.`,
            'warning'
          );
        }
        handleRefreshAll();
        if (shouldAutoOpenHistoryForNewFlight(savedFlight, settings)) {
          navigateDashboardModalUrl(`/dashboard/flights/${savedFlight.id}`, { replace: true });
          return true;
        }
        return false;
      }
      handleRefreshAll();
      return false;
    },
    [handleRefreshAll, settings, showActionToast]
  );

  const handleEmailQueueMutated = useCallback(() => {
    handleRefreshAll();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('flightsentry:email-queue-updated'));
    }
  }, [handleRefreshAll]);

  useEffect(() => {
    if (initialFlights === undefined) {
      void fetchFlights();
    }
    if (!initialSettings) {
      void fetchSettings();
    }

    const handleOpenQueueEvent = () => {
      setQueueRefreshKey(prev => prev + 1);
    };
    window.addEventListener('flightsentry:open-email-queue', handleOpenQueueEvent);

    return () => {
      window.removeEventListener('flightsentry:open-email-queue', handleOpenQueueEvent);
    };
  }, [initialFlights, initialSettings, fetchFlights, fetchSettings]);

  const {
    routeModal,
    isWizardOpen,
    wizardStepId,
    closeWizard,
    activeHistoryFlight,
    activeEditingFlight,
    isFlightModalOpen,
    handleCloseRouteModal,
    handleOnboardingStepChange,
    handleShowHistory,
    handleEdit,
    handleAddNew,
  } = useDashboardRouteModal({
    flights,
    flightsLoaded,
    settings,
    settingsSynced,
  });

  const isDashboardOverlayOpen =
    routeModal.type !== 'none' ||
    isWizardOpen ||
    Boolean(convertingFlight) ||
    Boolean(deletingFlight) ||
    Boolean(manualEntryFlight) ||
    Boolean(rebookingFlight);
  const isOverlayOpenRef = useRef(isDashboardOverlayOpen);
  isOverlayOpenRef.current = isDashboardOverlayOpen;

  // Background & focus sync paused while any modal is open to avoid visual flicker
  useEffect(() => {
    const handleSync = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (isOverlayOpenRef.current || isAnyModalOpen()) return;
      void fetchFlights();
      void fetchSettings();
      setQuotaRefreshTrigger(prev => prev + 1);
    };

    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleSync);

    const pollInterval = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        !isOverlayOpenRef.current &&
        !isAnyModalOpen()
      ) {
        void fetchFlights();
        setQuotaRefreshTrigger(prev => prev + 1);
      }
    }, 45000);

    return () => {
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleSync);
      clearInterval(pollInterval);
    };
  }, [fetchFlights, fetchSettings]);

  const handleOnboardingComplete = useCallback(
    async (updatedSettings?: Settings) => {
      if (updatedSettings) {
        setSettings(updatedSettings);
      } else {
        await fetchSettings();
      }
      closeWizard({ replace: true });
      setQuotaRefreshTrigger(prev => prev + 1);
    },
    [fetchSettings, closeWizard]
  );

  const dsStatus = useMemo(() => getDataSourceStatus(settings), [settings]);

  const handleUnpauseAll = async () => {
    if (!settings) return;
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        globalPause: 0,
        serpApiPaused: 0,
        searchApiPaused: 0,
        openfareScraperPaused: 0,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setSettings(updated);
      setQuotaRefreshTrigger(prev => prev + 1);
    }
  };

  // Default sort is soonest flight, with other sort options
  const sortedFlights = useMemo(() => {
    const list = [...flights];
    switch (sortBy) {
      case 'departure-soonest':
        return list.sort((a, b) => a.departureDate.localeCompare(b.departureDate));
      case 'departure-latest':
        return list.sort((a, b) => b.departureDate.localeCompare(a.departureDate));
      case 'price-low':
        return list.sort((a, b) => a.currentPrice - b.currentPrice);
      case 'price-high':
        return list.sort((a, b) => b.currentPrice - a.currentPrice);
      case 'route-az':
        return list.sort((a, b) => {
          const routeA = `${a.origin || ''}${a.destination || ''}`;
          const routeB = `${b.origin || ''}${b.destination || ''}`;
          return routeA.localeCompare(routeB);
        });
      default:
        return list;
    }
  }, [flights, sortBy]);

  return (
    <div>
      <DashboardToolbar
        flights={flights}
        filterBy={filterBy}
        sortBy={sortBy}
        viewMode={viewMode}
        onFilterChange={handleFilterChange}
        onSortChange={handleSortChange}
        onViewModeChange={handleViewModeChange}
        onAddNew={handleAddNew}
      />

      {/* Warning banner when data sources are unconfigured, paused, or exhausted */}
      {!dsStatus.available && (
        <div className="mb-6 p-4 rounded-lg bg-amber-950/30 border border-amber-800/60 flex items-start gap-3 text-amber-200 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="font-bold text-amber-100 block mb-0.5">
                {!dsStatus.configured
                  ? 'No Data Sources Configured'
                  : dsStatus.allPaused
                  ? 'All Data Sources Paused'
                  : 'API Quotas Exhausted'}
              </span>
              <span>
                {dsStatus.reason} Automated price checks are unavailable, though you can still add flights in Manual Mode or Points / Miles mode.
              </span>
            </div>
            {dsStatus.allPaused ? (
              <button
                type="button"
                onClick={handleUnpauseAll}
                className="self-start sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs bg-amber-950/60 hover:bg-amber-900/75 border border-amber-700/80 text-amber-200 hover:text-white font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Unpause All</span>
              </button>
            ) : (
              <Link href="/settings/data-sources" className="self-start sm:self-center flex-shrink-0 underline font-semibold text-white hover:text-amber-300 whitespace-nowrap">
                Configure Settings &rarr;
              </Link>
            )}
          </div>
        </div>
      )}

      <QuotaRibbon 
        refreshTrigger={quotaRefreshTrigger} 
        initialSettings={settings}
        initialScraperHealth={initialScraperHealth}
        initialCollapsed={initialQuotaCollapsed}
        isModalOpen={isDashboardOverlayOpen}
        onSettingsChange={setSettings} 
      />

      {(() => {
        const allActive = sortedFlights.filter(f => f.status !== 'Past');
        const allPast = sortedFlights.filter(f => f.status === 'Past');

        const activeFlights = allActive.filter(f => {
          if (filterBy === 'watching') return !isBookedFlight(f);
          if (filterBy === 'booked') return isBookedFlight(f);
          return true;
        });

        const pastFlights = allPast.filter(f => {
          if (filterBy === 'watching') return !isBookedFlight(f);
          if (filterBy === 'booked') return isBookedFlight(f);
          return true;
        });

        return (
          <>
            {activeFlights.length === 0 && pastFlights.length === 0 ? (
              <div className="py-16 text-center text-gunmetal-muted border-2 border-dashed border-gunmetal-border rounded-lg bg-gunmetal-card/40">
                <p className="text-base font-medium text-slate-300">No flights tracked yet</p>
                <p className="text-xs text-gunmetal-muted mt-1">Click "Add Flight" above to begin monitoring flight fares.</p>
              </div>
            ) : activeFlights.length === 0 ? (
              <div className="py-10 text-center text-gunmetal-muted border border-dashed border-gunmetal-border rounded-lg bg-gunmetal-card/40 mb-6">
                <p className="text-sm font-medium text-slate-300">No active flights currently monitored</p>
                <p className="text-xs text-gunmetal-muted mt-1">Check past flights below or click "Add Flight" to start tracking.</p>
              </div>
            ) : viewMode === 'cards' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {activeFlights.map(f => (
                  <FlightCard 
                    key={f.id} 
                    flight={f} 
                    settings={settings}
                    onRefresh={handleRefreshAll} 
                    onActionError={showActionError}
                    onActionWarning={showActionWarning}
                    onShowHistory={handleShowHistory}
                    onEdit={handleEdit} 
                    onConvertToBooked={handleCardConvertToBooked}
                    onOpenManualCheck={setManualEntryFlight}
                    onRebook={setRebookingFlight}
                    onDelete={setDeletingFlight}
                  />
                ))}
              </div>
            ) : (
              <FlightCardCondensed 
                flights={activeFlights} 
                settings={settings}
                onRefresh={handleRefreshAll} 
                onActionError={showActionError}
                onActionWarning={showActionWarning}
                onShowHistory={handleShowHistory}
                onEdit={handleEdit} 
                onConvertToBooked={handleCardConvertToBooked}
                onOpenManualCheck={setManualEntryFlight}
                onRebook={setRebookingFlight}
                onDelete={setDeletingFlight}
              />
            )}

            {/* Collapsible Hidden Section for Past Flights */}
            {pastFlights.length > 0 && (
              <div className="mt-10 pt-6 border-t border-gunmetal-border/80">
                <button
                  type="button"
                  onClick={() => setShowPastFlights(!showPastFlights)}
                  className="min-h-[44px] sm:min-h-[38px] flex items-center gap-2 text-sm font-bold text-slate-300 hover:text-white transition-colors py-2 px-3 rounded-md bg-gunmetal-card border border-gunmetal-border shadow-sm mb-4 cursor-pointer"
                >
                  <ChevronRight className={`w-4 h-4 transition-transform duration-200 ${showPastFlights ? 'rotate-90' : ''}`} />
                  <span>Past Flights ({pastFlights.length})</span>
                  <span className="text-xs text-gunmetal-muted font-normal ml-1">
                    (Checks disabled)
                  </span>
                </button>

                {showPastFlights && (
                  viewMode === 'cards' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                      {pastFlights.map(f => (
                        <FlightCard 
                          key={f.id} 
                          flight={f} 
                          settings={settings}
                          onRefresh={handleRefreshAll} 
                          onActionError={showActionError}
                          onShowHistory={handleShowHistory} 
                          onEdit={handleEdit} 
                          onDelete={setDeletingFlight}
                        />
                      ))}
                    </div>
                  ) : (
                    <FlightCardCondensed 
                      flights={pastFlights} 
                      settings={settings}
                      onRefresh={handleRefreshAll} 
                      onActionError={showActionError}
                      onShowHistory={handleShowHistory} 
                      onEdit={handleEdit} 
                      onDelete={setDeletingFlight}
                    />
                  )
                )}
              </div>
            )}
          </>
        );
      })()}

      {children}

      <DashboardModals
        settings={settings}
        activeHistoryFlight={activeHistoryFlight}
        activeEditingFlight={activeEditingFlight}
        isFlightModalOpen={isFlightModalOpen}
        manualEntryFlight={manualEntryFlight}
        rebookingFlight={rebookingFlight}
        convertingFlight={convertingFlight}
        convertTargetMode={convertTargetMode}
        convertCandidate={convertCandidate}
        deletingFlight={deletingFlight}
        isEmailQueueOpen={routeModal.type === 'email-queue'}
        highlightedQueueItemId={routeModal.type === 'email-queue' ? routeModal.highlightedItemId : null}
        queueRefreshKey={queueRefreshKey}
        isOnboardingOpen={isWizardOpen}
        onboardingStepId={wizardStepId}
        initialScraperHealth={initialScraperHealth}
        initialImapAccounts={initialImapAccounts}
        initialAuthStatus={initialAuthStatus}
        initialPastSummary={initialPastSummary}
        onCloseRouteModal={handleCloseRouteModal}
        onRefreshAll={handleRefreshAll}
        onFlightModalSuccess={handleFlightModalSuccess}
        onEmailQueueMutated={handleEmailQueueMutated}
        onEditFlight={handleEdit}
        onOpenConvert={handleOpenConvertModal}
        onNotify={showActionToast}
        onCloseManualEntry={() => setManualEntryFlight(null)}
        onCloseRebook={() => setRebookingFlight(null)}
        onCloseConvert={handleCloseConvertModal}
        onCloseDelete={() => setDeletingFlight(null)}
        onSettingsUpdated={setSettings}
        onOnboardingStepChange={handleOnboardingStepChange}
        onOnboardingComplete={handleOnboardingComplete}
      />

      <FloatingToast
        toast={actionToast}
        onDismiss={dismissActionToast}
        onPause={pauseActionToastTimer}
        onResume={resumeActionToastTimer}
      />
    </div>
  );
}