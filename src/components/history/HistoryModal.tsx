'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flight, IgnoredItineraryRule, PriceHistory, Settings } from '@/types';
import { useFlightActions } from '@/hooks/useFlightActions';
import RouteCorridorSummary from './RouteCorridorSummary';
import CarrierBreakdownTable from '../carrierBreakdown/CarrierBreakdownTable';
import type { ConvertPreselectedCandidate } from '../convertModal/ConvertFlightModal';
import type { PickFlightHandler } from '../common/PickFlightButtons';
import { computeRouteCorridor, computeStopComparisonMetrics, filterHistoryForStopView, hasRouteAlternatives, StopViewMode } from '@/utils/routeIntelligence';
import { isBookedFlight } from '@/utils/flightHelpers';
import { isPointsCurrency } from '@/utils/format';
import { computeFlexDateMatrix, expandFlexDateWindow, formatShortFlexDate, normalizeDepartureFlexDays, projectHistoryForFlexDate } from '@/utils/flexDates';
import { parseIgnoredItineraries } from '@/utils/ignoredItineraries';
import { getTrackedTarget } from '@/utils/trackedItinerary';
import { readJsonResponse } from '@/utils/httpResponse';
import { buildDayGroups, useFlightHistory } from './useFlightHistory';
import HistoryModalHeader from './HistoryModalHeader';
import HistoryMetadataStrip from './HistoryMetadataStrip';
import HistoryStopFilterBar from './HistoryStopFilterBar';
import HistoryFlexDatePillBar from './HistoryFlexDatePillBar';
import FlexDateComparisonMatrix from './FlexDateComparisonMatrix';
import RoundTripFilterBar from './RoundTripFilterBar';
import { useRoundTripFilter } from './useRoundTripFilter';
import HistoryIgnoredFlightsBar from './HistoryIgnoredFlightsBar';
import HistoryScheduleChangePanel from './HistoryScheduleChangePanel';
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
  refreshTrigger?: number;
  onClose: () => void;
  onEditFlight?: (flight: Flight) => void;
  onOpenConvert?: (
    flight: Flight,
    mode?: 'booked' | 'flight_watch',
    candidate?: ConvertPreselectedCandidate | null
  ) => void;
  onUpdateFlight?: (updatedFlight?: Flight) => void;
  onDeleteFlight?: (flight: Flight) => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'warning') => void;
}

export default function HistoryModal({
  flight,
  settings,
  isSubModalOpen = false,
  refreshTrigger = 0,
  onClose,
  onEditFlight,
  onOpenConvert,
  onUpdateFlight,
  onDeleteFlight,
  onNotify,
}: Props) {
  const [overlayRouteFloor, setOverlayRouteFloor] = useState(false);
  const [previewOppositeStops, setPreviewOppositeStops] = useState(false);
  const [isManualEntryOpen, setIsManualEntryOpen] = useState(false);
  const [isRebookOpen, setIsRebookOpen] = useState(false);
  const anySubModalOpen = isManualEntryOpen || isRebookOpen || isSubModalOpen;
  const { history, loading, loadHistory } = useFlightHistory(
    flight,
    settings?.timezone,
    anySubModalOpen,
    refreshTrigger
  );
  const [isRevertingRoute, setIsRevertingRoute] = useState(false);
  const [isMutatingIgnore, setIsMutatingIgnore] = useState(false);
  const [selectedFlexDate, setSelectedFlexDate] = useState<'all' | string>('all');
  const [pinningDate, setPinningDate] = useState<string | null>(null);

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
        const parsed = await readJsonResponse(res, 'Failed to update ignored flights.');
        if (!parsed.ok || !parsed.data) {
          onNotify?.(parsed.errorMessage || 'Failed to update ignored flights.', 'error');
          return;
        }
        onUpdateFlight?.(parsed.data.flight as Flight);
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
      const parsed = await readJsonResponse<Flight>(res, 'Failed to revert flight to Route Watch.');
      if (!parsed.ok || !parsed.data) {
        onNotify?.(parsed.errorMessage || 'Failed to revert flight to Route Watch.', 'error');
        return;
      }
      loadHistory(flight.id, true);
      onUpdateFlight?.(parsed.data);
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
    setSelectedFlexDate('all');
    setPinningDate(null);
  }, [flight?.id]);

  const activeFlexDays = useMemo(
    () =>
      flight
        ? normalizeDepartureFlexDays(flight.departureFlexDays, {
            tripType: flight.tripType,
            searchMode: flight.searchMode,
          })
        : 0,
    [flight]
  );

  const flexDates = useMemo(
    () =>
      flight && activeFlexDays > 0
        ? expandFlexDateWindow(flight.departureDate, activeFlexDays, {
            direction: flight.departureFlexDirection,
          })
        : [],
    [flight, activeFlexDays]
  );

  useEffect(() => {
    if (selectedFlexDate !== 'all' && !flexDates.includes(selectedFlexDate)) {
      setSelectedFlexDate('all');
    }
  }, [selectedFlexDate, flexDates]);

  const handlePinFlexDate = useCallback(
    async (targetDate: string) => {
      if (!flight || pinningDate) return;
      setPinningDate(targetDate);
      try {
        const cleanAirline =
          flight.airline && flight.airline.toUpperCase() !== 'ALL' ? flight.airline : '';
        const res = await fetch(`/api/flights/${flight.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            searchMode: flight.searchMode,
            tripType: 'one_way',
            origin: flight.origin,
            destination: flight.destination,
            departureDate: targetDate,
            departureFlexDays: 0,
            departureFlexDirection: 'both',
            airline: cleanAirline,
            bookingAirline: flight.bookingAirline || null,
            flightNumber: flight.flightNumber || null,
            includedAirlines: flight.includedAirlines || null,
            excludedAirlines: flight.excludedAirlines || null,
            fareTier: flight.fareTier,
            cabinClass: flight.cabinClass,
            passengers: flight.passengers ?? 1,
            carryOnBags: flight.carryOnBags ?? 0,
            checkedBags: flight.checkedBags ?? 0,
            estimateStandardWithBag: flight.estimateStandardWithBag ?? 1,
            baselinePrice: flight.baselinePrice > 0 ? flight.baselinePrice : null,
            purchasePrice: flight.purchasePrice ?? null,
            nonFareExtrasAmount: flight.nonFareExtrasAmount ?? null,
            targetPrice: flight.targetPrice ?? null,
            minDropDollar: flight.minDropDollar ?? null,
            minDropPercent: flight.minDropPercent ?? null,
            minIncreaseDollar: flight.minIncreaseDollar ?? null,
            minIncreasePercent: flight.minIncreasePercent ?? null,
            priceTrackingDirection: flight.priceTrackingDirection || 'drop',
            notes: flight.notes || null,
            scheduleOverride: flight.scheduleOverride || null,
            disableNotifications: flight.disableNotifications ?? 0,
            earliestDeparture: flight.earliestDeparture || null,
            latestDeparture: flight.latestDeparture || null,
            noRedeye: flight.noRedeye ?? 0,
            maxStops: flight.maxStops ?? null,
            maxLayoverMinutes: flight.maxLayoverMinutes ?? null,
            excludedConnectingAirports: flight.excludedConnectingAirports || null,
            maxTotalDurationMinutes: flight.maxTotalDurationMinutes ?? null,
            currency: flight.currency || settings?.currency || 'USD',
            status: flight.status,
            isPaused: flight.isPaused ?? 0,
            isManual: flight.isManual ?? 0,
            monitorRouteAlternatives: flight.monitorRouteAlternatives ?? 0,
          }),
        });
        const parsed = await readJsonResponse<Flight>(res, 'Failed to pin departure date.');
        if (!parsed.ok || !parsed.data) {
          onNotify?.(parsed.errorMessage || 'Failed to pin departure date.', 'error');
          return;
        }
        setSelectedFlexDate('all');
        loadHistory(flight.id, true);
        onUpdateFlight?.(parsed.data);
        onNotify?.(
          `Pinned departure date to ${formatShortFlexDate(targetDate, { includeWeekday: true })} (Exact Date)`,
          'success'
        );
      } catch {
        onNotify?.('Network error pinning departure date.', 'error');
      } finally {
        setPinningDate(null);
      }
    },
    [flight, pinningDate, settings?.currency, loadHistory, onUpdateFlight, onNotify]
  );

  const isNonstopSaved = flight?.maxStops === 0;
  const canToggleStops = useMemo(
    () => Boolean(flight && hasRouteAlternatives(flight, history)),
    [flight, history]
  );
  // Without route options to compare, the stops view must not hide the tracked flight itself
  const activeStopViewMode: StopViewMode = !canToggleStops
    ? 'all-stops'
    : isNonstopSaved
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
      {
        origin: flight.origin,
        destination: flight.destination,
        // The route overlay compares the whole route, so only it keeps each check's cheapest fare
        trackedTarget: overlayRouteFloor ? null : getTrackedTarget(flight),
      }
    );
  }, [history, activeStopViewMode, flight, overlayRouteFloor]);

  const isFlexWindowActive = activeFlexDays > 0 && flexDates.length > 1;
  const isScopedToSingleFlexDate = isFlexWindowActive && selectedFlexDate !== 'all';

  const flexDateMatrixRows = useMemo(() => {
    if (!flight || !isFlexWindowActive) return [];
    return computeFlexDateMatrix(
      filteredHistory,
      flexDates,
      flight.departureDate,
      flight.ignoredItineraries
    );
  }, [flight, isFlexWindowActive, filteredHistory, flexDates]);

  const activeScopedHistory = useMemo(() => {
    if (!flight || !isScopedToSingleFlexDate) return filteredHistory;
    return projectHistoryForFlexDate(
      filteredHistory,
      selectedFlexDate,
      flight.ignoredItineraries,
      flight.departureDate
    );
  }, [flight, isScopedToSingleFlexDate, filteredHistory, selectedFlexDate]);

  const roundTripFilter = useRoundTripFilter(flight, activeScopedHistory);

  const projectedHistoryById = useMemo(() => {
    const map: Record<number, PriceHistory> = {};
    activeScopedHistory.forEach(item => {
      map[item.id] = item;
    });
    return map;
  }, [activeScopedHistory]);

  const rawStopFilteredHistory = useMemo(() => {
    if (!flight) return [];
    const base = filterHistoryForStopView(history, activeStopViewMode, flight.maxStops, null, {
      trackedTarget: getTrackedTarget(flight),
    });
    if (!isScopedToSingleFlexDate) return base;
    return projectHistoryForFlexDate(base, selectedFlexDate, null, flight.departureDate);
  }, [history, activeStopViewMode, flight, isScopedToSingleFlexDate, selectedFlexDate]);

  const logDayGroups = useMemo(
    () => buildDayGroups(rawStopFilteredHistory, settings?.timezone, projectedHistoryById),
    [rawStopFilteredHistory, settings?.timezone, projectedHistoryById]
  );

  const stopComparison = useMemo(() => {
    if (!flight) return null;
    return computeStopComparisonMetrics(isScopedToSingleFlexDate ? activeScopedHistory : history, flight);
  }, [history, activeScopedHistory, isScopedToSingleFlexDate, flight]);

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

  const handlePickFlight: PickFlightHandler = (candidate, mode) => {
    onOpenConvert?.(flight, mode, candidate);
  };

  const selectedFlexRow = isScopedToSingleFlexDate
    ? flexDateMatrixRows.find((r) => r.date === selectedFlexDate) || null
    : null;

  const effectiveCurrentFloor = isScopedToSingleFlexDate
    ? (selectedFlexRow?.currentLowestPrice ?? 0)
    : isNonstopSaved
    ? flight.currentPrice
    : previewOppositeStops
    ? (stopComparison?.current.nonstop ?? 0)
    : flight.currentPrice;

  const corridorMetrics = computeRouteCorridor(activeScopedHistory, effectiveCurrentFloor);

  return (
    <>
      <ModalShell
        isOpen={Boolean(flight)}
        onClose={onClose}
        tier="tier3"
        disableEscape={anySubModalOpen}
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
          <HistoryScheduleChangePanel
            flight={flight}
            settings={settings}
            refreshKey={`${refreshTrigger}|${flight.pendingScheduleAlertKind ?? ''}|${flight.flightNumber ?? ''}|${flight.ignoredItineraries ?? ''}`}
            onFlightChanged={(updated) => {
              loadHistory(flight.id, true);
              onUpdateFlight?.(updated);
            }}
            onStopTracking={() => void toggleStatus(flight)}
            onDeleteFlight={onDeleteFlight ? () => onDeleteFlight(flight) : undefined}
            onNotify={onNotify}
          />

          <HistoryMetadataStrip flight={flight} settings={settings} />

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

          {isFlexWindowActive && (
            <HistoryFlexDatePillBar
              rows={flexDateMatrixRows}
              selectedDate={selectedFlexDate}
              currency={flight.currency || settings?.currency}
              pinningDate={pinningDate}
              canPinDate={!isPast}
              onSelectDate={setSelectedFlexDate}
              onPinDate={(d) => void handlePinFlexDate(d)}
            />
          )}

          <HistoryChartSection
            flight={flight}
            settings={settings}
            history={activeScopedHistory}
            rawHistory={isScopedToSingleFlexDate ? rawStopFilteredHistory : history}
            isFlightNumMode={isFlightNumMode}
            overlayRouteFloor={overlayRouteFloor}
            onToggleOverlay={() => setOverlayRouteFloor(prev => !prev)}
            showStopComparison={previewOppositeStops}
            flexCompareDates={
              isFlexWindowActive && selectedFlexDate === 'all' ? flexDates : undefined
            }
            flexAnchorDate={flight.departureDate}
          />

          {isFlexWindowActive && selectedFlexDate === 'all' && (
            <FlexDateComparisonMatrix
              rows={flexDateMatrixRows}
              flight={flight}
              fallbackCurrency={settings?.currency}
              pinningDate={pinningDate}
              canPinDate={!isPast}
              onSelectDate={setSelectedFlexDate}
              onPinDate={(d) => void handlePinFlexDate(d)}
            />
          )}

          {roundTripFilter.isAvailable && (
            <RoundTripFilterBar
              filter={roundTripFilter}
              currency={flight.currency || settings?.currency}
              timeFormat={settings?.timeFormat || '12h'}
            />
          )}

          {(isRouteMode || overlayRouteFloor) &&
            (!isFlexWindowActive || selectedFlexDate !== 'all') && (
              <CarrierBreakdownTable
                history={activeScopedHistory}
                flight={
                  isScopedToSingleFlexDate
                    ? { ...flight, departureDate: selectedFlexDate }
                    : flight
                }
                timeFormat={settings?.timeFormat || '12h'}
                canWatchFlight={canWatchSpecificFlight}
                roundTripSelection={roundTripFilter.activeSelection}
                onIgnoreFlight={handleIgnoreFlight}
                onPickFlight={canWatchSpecificFlight ? handlePickFlight : undefined}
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
            roundTripSelection={roundTripFilter.activeSelection}
            onIgnoreFlight={handleIgnoreFlight}
            onUnignoreFlight={handleUnignoreFlight}
            onPickFlight={canWatchSpecificFlight ? handlePickFlight : undefined}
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