'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flight, IgnoredItineraryRule, PriceHistory, Settings } from '@/types';
import { useFlightActions } from '@/hooks/useFlightActions';
import RouteCorridorSummary from './RouteCorridorSummary';
import CarrierBreakdownTable from '../carrierBreakdown/CarrierBreakdownTable';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';
import { computeRouteCorridor, computeStopComparisonMetrics, filterHistoryForStopView, StopViewMode } from '@/utils/routeIntelligence';
import { isBookedFlight } from '@/utils/flightHelpers';
import { isPointsCurrency } from '@/utils/format';
import { parseIgnoredItineraries } from '@/utils/ignoredItineraries';
import { buildDayGroups, useFlightHistory } from './useFlightHistory';
import HistoryModalHeader from './HistoryModalHeader';
import HistoryStopFilterBar from './HistoryStopFilterBar';
import HistoryIgnoredFlightsBar from './HistoryIgnoredFlightsBar';
import FlightStatBadges from './FlightStatBadges';
import HistoryChartSection from './HistoryChartSection';
import HistoryIntradayLog from './HistoryIntradayLog';
import ManualPriceEntryModal from './ManualPriceEntryModal';
import RebookFlightModal from './RebookFlightModal';
import ModalShell from '../common/ModalShell';

interface Props {
  flight: Flight | null;
  settings?: Settings | null;
  isSubModalOpen?: boolean;
  onClose: () => void;
  onEditFlight?: (flight: Flight) => void;
  onOpenConvert?: (
    flight: Flight,
    mode?: 'booked' | 'flight_watch',
    candidate?: ConvertPreselectedCandidate | null
  ) => void;
  onUpdateFlight?: (updatedFlight?: Flight) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'warning') => void;
}

export default function HistoryModal({
  flight,
  settings,
  isSubModalOpen = false,
  onClose,
  onEditFlight,
  onOpenConvert,
  onUpdateFlight,
  onNotify,
}: Props) {
  const { history, loading, loadHistory } = useFlightHistory(flight, settings?.timezone);
  const [overlayRouteFloor, setOverlayRouteFloor] = useState(false);
  const [previewOppositeStops, setPreviewOppositeStops] = useState(false);
  const [isManualEntryOpen, setIsManualEntryOpen] = useState(false);
  const [isRebookOpen, setIsRebookOpen] = useState(false);
  const [isRevertingRoute, setIsRevertingRoute] = useState(false);
  const [isMutatingIgnore, setIsMutatingIgnore] = useState(false);

  const ignoredRules = useMemo(
    () => parseIgnoredItineraries(flight?.ignoredItineraries),
    [flight?.ignoredItineraries]
  );

  const mutateIgnoredItineraries = useCallback(
    async (
      payload:
        | { action: 'add'; rule: Partial<IgnoredItineraryRule> }
        | { action: 'remove'; rule: Partial<IgnoredItineraryRule> }
        | { action: 'clear' },
      successMsg: string
    ) => {
      if (!flight || isMutatingIgnore) return;
      setIsMutatingIgnore(true);
      try {
        const res = await fetch(`/api/flights/${flight.id}/ignore`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          onNotify?.(data.error || 'Failed to update ignored flights.', 'error');
          return;
        }
        onUpdateFlight?.(data.flight as Flight);
        onNotify?.(successMsg, 'success');
      } catch {
        onNotify?.('Network error updating ignored flights.', 'error');
      } finally {
        setIsMutatingIgnore(false);
      }
    },
    [flight, isMutatingIgnore, onUpdateFlight, onNotify]
  );

  const handleIgnoreFlight = useCallback(
    (rule: Partial<IgnoredItineraryRule>) => {
      const label = `${rule.airline || ''} ${rule.flightNumber || ''}`.trim();
      void mutateIgnoredItineraries(
        { action: 'add', rule },
        `Ignored ${label} — excluded from prices, alerts & charts`
      );
    },
    [mutateIgnoredItineraries]
  );

  const handleUnignoreFlight = useCallback(
    (rule: Partial<IgnoredItineraryRule>) => {
      const label = `${rule.airline || ''} ${rule.flightNumber || ''}`.trim();
      void mutateIgnoredItineraries(
        { action: 'remove', rule },
        `Restored ${label} to active tracking`
      );
    },
    [mutateIgnoredItineraries]
  );

  const handleClearIgnoredFlights = useCallback(() => {
    void mutateIgnoredItineraries({ action: 'clear' }, 'Restored all ignored flights');
  }, [mutateIgnoredItineraries]);

  const handleActionRefresh = useCallback(() => {
    if (flight?.id) {
      loadHistory(flight.id, true);
    }
    onUpdateFlight?.();
  }, [flight?.id, loadHistory, onUpdateFlight]);

  const handleActionError = useCallback(
    (msg: string) => {
      onNotify?.(msg, 'error');
    },
    [onNotify]
  );

  const handleActionWarning = useCallback(
    (msg: string) => {
      onNotify?.(msg, 'warning');
    },
    [onNotify]
  );

  const { toggleStatus, checkNow, loadingFlightId } = useFlightActions(
    handleActionRefresh,
    handleActionError,
    handleActionWarning
  );

  const handleRevertToRouteWatch = useCallback(async () => {
    if (!flight || isRevertingRoute) return;
    setIsRevertingRoute(true);
    try {
      const res = await fetch(`/api/flights/${flight.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetMode: 'route_watch' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify?.(data.error || 'Failed to revert flight to Route Watch.', 'error');
        return;
      }
      loadHistory(flight.id, true);
      onUpdateFlight?.(data as Flight);
      onNotify?.('Reverted to Route Watch', 'success');
    } catch {
      onNotify?.('Network error reverting to Route Watch.', 'error');
    } finally {
      setIsRevertingRoute(false);
    }
  }, [flight, isRevertingRoute, loadHistory, onUpdateFlight, onNotify]);

  // Reset ephemeral modal-only toggles whenever a different flight is opened
  useEffect(() => {
    setOverlayRouteFloor(false);
    setPreviewOppositeStops(false);
  }, [flight?.id]);

  const isNonstopSaved = flight?.maxStops === 0;
  const activeStopViewMode: StopViewMode = isNonstopSaved
    ? (previewOppositeStops ? 'all-stops' : 'nonstop-only')
    : (previewOppositeStops ? 'nonstop-only' : 'all-stops');

  const rawHistoryById = useMemo(() => {
    const map: Record<number, PriceHistory> = {};
    history.forEach(item => {
      map[item.id] = item;
    });
    return map;
  }, [history]);

  const filteredHistory = useMemo(() => {
    if (!flight) return [];
    return filterHistoryForStopView(
      history,
      activeStopViewMode,
      flight.maxStops,
      flight.ignoredItineraries,
      { origin: flight.origin, destination: flight.destination }
    );
  }, [history, activeStopViewMode, flight]);

  const projectedHistoryById = useMemo(() => {
    const map: Record<number, PriceHistory> = {};
    filteredHistory.forEach(item => {
      map[item.id] = item;
    });
    return map;
  }, [filteredHistory]);

  const rawStopFilteredHistory = useMemo(() => {
    if (!flight) return [];
    return filterHistoryForStopView(history, activeStopViewMode, flight.maxStops);
  }, [history, activeStopViewMode, flight]);

  const logDayGroups = useMemo(
    () => buildDayGroups(rawStopFilteredHistory, settings?.timezone, projectedHistoryById),
    [rawStopFilteredHistory, settings?.timezone, projectedHistoryById]
  );

  const stopComparison = useMemo(() => {
    if (!flight) return null;
    return computeStopComparisonMetrics(history, flight);
  }, [history, flight]);

  if (!flight) return null;

  const isFlightNumMode = Boolean(flight.searchMode === 'FlightNumber' && flight.flightNumber);
  const isRouteMode = !isFlightNumMode;
  const isPast = flight.status === 'Past';
  const isPurchased = isBookedFlight(flight);
  const canWatchSpecificFlight =
    !isPast &&
    !isPurchased &&
    flight.isManual !== 1 &&
    !isPointsCurrency(flight.currency) &&
    Boolean(onOpenConvert);

  const handleWatchCandidate = (candidate: ConvertPreselectedCandidate) => {
    onOpenConvert?.(flight, 'flight_watch', candidate);
  };

  const canToggleStops =
    isRouteMode || flight.monitorRouteAlternatives === 1 || history.some(h => Boolean(h.metadata));

  const effectiveCurrentFloor = isNonstopSaved
    ? flight.currentPrice
    : previewOppositeStops
    ? (stopComparison?.current.nonstop ?? 0)
    : flight.currentPrice;

  const corridorMetrics = computeRouteCorridor(filteredHistory, effectiveCurrentFloor);

  return (
    <>
      <ModalShell
        isOpen={Boolean(flight)}
        onClose={onClose}
        tier="tier3"
        disableEscape={isManualEntryOpen || isRebookOpen || isSubModalOpen}
        panelClassName={
          isPast
            ? 'border-slate-800/80'
            : isPurchased
            ? 'border-l-4 border-l-emerald-500'
            : 'border-l-4 border-l-sky-500/70'
        }
      >
        <HistoryModalHeader
          flight={flight}
          settings={settings}
          isFlightNumMode={isFlightNumMode}
          isActionBusy={loadingFlightId === flight.id}
          isRevertingRoute={isRevertingRoute}
          onClose={onClose}
          onCheckNow={() => void checkNow(flight)}
          onTogglePause={() => void toggleStatus(flight)}
          onEdit={onEditFlight ? () => onEditFlight(flight) : undefined}
          onConvertToBooked={
            onOpenConvert ? () => onOpenConvert(flight, 'booked', null) : undefined
          }
          onWatchSpecificFlight={
            onOpenConvert ? () => onOpenConvert(flight, 'flight_watch', null) : undefined
          }
          onRevertToRouteWatch={() => void handleRevertToRouteWatch()}
          onOpenManualEntry={() => setIsManualEntryOpen(true)}
          onOpenRebook={() => setIsRebookOpen(true)}
        />

        <div className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-5 sm:space-y-6 min-h-0">
          {canToggleStops && (
            <HistoryStopFilterBar
              savedMaxStops={flight.maxStops}
              previewOppositeStops={previewOppositeStops}
              onTogglePreview={setPreviewOppositeStops}
            />
          )}

          {isRouteMode ? (
            <RouteCorridorSummary
              metrics={corridorMetrics}
              currency={flight.currency}
              passengers={flight.passengers}
              baselinePrice={flight.baselinePrice}
              purchasePrice={flight.purchasePrice}
              nonFareExtrasAmount={flight.nonFareExtrasAmount}
              stopComparison={stopComparison}
              showStopComparison={previewOppositeStops}
            />
          ) : (
            <FlightStatBadges
              flight={flight}
              allTimeLow={corridorMetrics.allTimeLow}
              totalChecks={filteredHistory.length}
              stopComparison={stopComparison}
              showStopComparison={previewOppositeStops}
            />
          )}

          {overlayRouteFloor && isFlightNumMode && (
            <RouteCorridorSummary
              metrics={corridorMetrics}
              currency={flight.currency}
              passengers={flight.passengers}
              baselinePrice={flight.baselinePrice}
              purchasePrice={flight.purchasePrice}
              nonFareExtrasAmount={flight.nonFareExtrasAmount}
              stopComparison={stopComparison}
              showStopComparison={previewOppositeStops}
            />
          )}

          <HistoryChartSection
            flight={flight}
            settings={settings}
            history={filteredHistory}
            rawHistory={history}
            isFlightNumMode={isFlightNumMode}
            overlayRouteFloor={overlayRouteFloor}
            onToggleOverlay={() => setOverlayRouteFloor(prev => !prev)}
            showStopComparison={previewOppositeStops}
          />

          {(isRouteMode || overlayRouteFloor) && (
            <CarrierBreakdownTable
              history={filteredHistory}
              flight={flight}
              timeFormat={settings?.timeFormat || '12h'}
              canWatchFlight={canWatchSpecificFlight}
              onIgnoreFlight={handleIgnoreFlight}
              onWatchFlight={canWatchSpecificFlight ? handleWatchCandidate : undefined}
            />
          )}

          <HistoryIgnoredFlightsBar
            rules={ignoredRules}
            rawHistory={history}
            flight={flight}
            timeFormat={settings?.timeFormat || '12h'}
            busy={isMutatingIgnore}
            onUnignore={handleUnignoreFlight}
            onClearAll={handleClearIgnoredFlights}
          />

          <HistoryIntradayLog
            dayGroups={logDayGroups}
            rawHistoryById={rawHistoryById}
            projectedHistoryById={projectedHistoryById}
            flight={flight}
            ignoredRules={ignoredRules}
            settings={settings}
            loading={loading}
            totalChecks={rawStopFilteredHistory.length}
            showStopComparison={previewOppositeStops}
            canWatchFlight={canWatchSpecificFlight}
            ignoreBusy={isMutatingIgnore}
            onIgnoreFlight={handleIgnoreFlight}
            onUnignoreFlight={handleUnignoreFlight}
            onWatchFlight={canWatchSpecificFlight ? handleWatchCandidate : undefined}
          />
        </div>
      </ModalShell>

      <ManualPriceEntryModal
        isOpen={isManualEntryOpen}
        flight={flight}
        onClose={() => setIsManualEntryOpen(false)}
        onSuccess={(updatedFlight) => {
          if (flight?.id) loadHistory(flight.id, false);
          if (onUpdateFlight) onUpdateFlight(updatedFlight);
        }}
      />

      <RebookFlightModal
        isOpen={isRebookOpen}
        flight={flight}
        onClose={() => setIsRebookOpen(false)}
        onSuccess={(updatedFlight) => {
          if (flight?.id) loadHistory(flight.id, false);
          if (onUpdateFlight) onUpdateFlight(updatedFlight);
        }}
      />
    </>
  );
}