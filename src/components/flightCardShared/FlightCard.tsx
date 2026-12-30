'use client';

import { memo, useCallback, useMemo, useState } from 'react';
import { Flight, Settings } from '@/types';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { isBookedFlight } from '@/utils/flightHelpers';
import { areCardDisplaySettingsEqual } from '@/utils/flightMemoCompare';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { getCurrentPriceAirline, getOperatingAirlines } from '@/utils/airline';
import { resolveFlightScraperEngine } from '@/utils/scraperEngine';
import AirlineBadge from '../common/AirlineBadge';
import DegradedFilterBadge from '../common/DegradedFilterBadge';
import SearchWarningBadge from '../common/SearchWarningBadge';
import ScraperEngineTag from '../common/ScraperEngineTag';
import FlightStatusBadges from './FlightStatusBadges';
import FlightRouteDisplay from './FlightRouteDisplay';
import FlightCabinBadges from './FlightCabinBadges';
import FlightTravelerBadges from './FlightTravelerBadges';
import FlightTargetAlertChip from './FlightTargetAlertChip';
import FlightActionBar from './FlightActionBar';
import { Coins } from 'lucide-react';

interface Props {
  flight: Flight;
  settings?: Settings | null;
  onRefresh: () => void;
  onActionError?: (message: string) => void;
  onActionWarning?: (message: string) => void;
  onShowHistory: (flight: Flight) => void;
  onEdit: (flight: Flight) => void;
  onConvertToBooked?: (flight: Flight) => void;
  onOpenManualCheck?: (flight: Flight) => void;
  onRebook?: (flight: Flight) => void;
  onDelete: (flight: Flight) => void;
}

function FlightCard({
  flight,
  settings,
  onRefresh,
  onActionError,
  onActionWarning,
  onShowHistory,
  onEdit,
  onConvertToBooked,
  onOpenManualCheck,
  onRebook,
  onDelete,
}: Props) {
  const effectiveCurrency = flight.currency || settings?.currency || 'USD';
  const [isTopHovered, setIsTopHovered] = useState(false);

  const isPast = flight.status === 'Past';
  const isBooked = isBookedFlight(flight);
  const purchaseBreakdown = resolveFlightPurchaseBreakdown(flight);
  const hasPurchasePrice = purchaseBreakdown.hasPurchasePrice;
  const showExtrasBreakdown =
    isBooked && purchaseBreakdown.hasExtras && !isPointsCurrency(flight.currency);
  const benchmarkPrice = isBooked && hasPurchasePrice ? flight.purchasePrice! : flight.baselinePrice;
  const benchmarkLabel = isBooked ? (showExtrasBreakdown ? 'Base' : 'Paid') : 'Initial';
  const isDrop = flight.currentPrice < benchmarkPrice;
  const delta = benchmarkPrice - flight.currentPrice;

  const isFlightNumMode = flight.searchMode === 'FlightNumber' && Boolean(flight.flightNumber);
  const isManualMode = flight.isManual === 1 || isPointsCurrency(flight.currency);
  const paxCount = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const operatingAirlines = useMemo(() => getOperatingAirlines(flight), [flight]);
  const currentPriceAirline = useMemo(() => getCurrentPriceAirline(flight), [flight]);
  const scraperEngine = useMemo(() => resolveFlightScraperEngine(flight), [flight]);
  const handleOpenHistory = useCallback(() => {
    onShowHistory(flight);
  }, [onShowHistory, flight]);

  return (
    <div className={`bg-gunmetal-card rounded-lg shadow-sm border ${
      isPast
        ? 'border-slate-800/80 bg-gunmetal-card/60 opacity-70'
        : isBooked
        ? 'border-gunmetal-border border-l-4 border-l-emerald-500 bg-gunmetal-card hover:border-emerald-600'
        : 'border-gunmetal-border border-l-4 border-l-sky-500/70 bg-gunmetal-card hover:border-sky-600'
    } p-4 sm:p-5 flex flex-col justify-between transition-colors group/card`}>
      {/* Top 2/3 Clickable Region -> Directly Opens History Modal */}
      <div
        onClick={handleOpenHistory}
        onMouseEnter={() => setIsTopHovered(true)}
        onMouseLeave={() => setIsTopHovered(false)}
        className="cursor-pointer select-none flex-1 flex flex-col justify-between"
        aria-label="View flight price history, trend graph and carrier matrix"
      >
        <div>
          <div className="flex justify-between items-start mb-2">
            <div className="min-w-0 pr-2">
              <FlightRouteDisplay
                flight={flight}
                variant="card"
                timeFormat={settings?.timeFormat || '12h'}
              />
            </div>
            <FlightStatusBadges flight={flight} size="sm" align="end" />
          </div>

          {/* Dedicated Operating Airlines Bubble Row for Route Mode */}
          {!isBooked && !isFlightNumMode && operatingAirlines.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {operatingAirlines.map((code, idx) => (
                <AirlineBadge
                  key={code}
                  code={code}
                  size="xs"
                  showFlightNumber={false}
                  align={idx === 0 ? 'left' : 'center'}
                />
              ))}
            </div>
          )}

          <div className="my-2.5 space-y-1.5">
            <FlightCabinBadges flight={flight} size="sm" showRebookSavings showPnr />
            <FlightTravelerBadges flight={flight} size="sm" align="left" />
            {(scraperEngine || flight.latestDegradedFilters || flight.latestSearchWarnings) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <ScraperEngineTag engine={scraperEngine} size="xs" align="left" />
                <DegradedFilterBadge
                  degradedFilters={flight.latestDegradedFilters}
                  size="sm"
                  align="left"
                />
                <SearchWarningBadge searchWarnings={flight.latestSearchWarnings} />
              </div>
            )}
          </div>

          {/* Price & Target Alert Block */}
          <div className="flex justify-between items-end gap-3 mt-3 mb-2">
            <div className="flex-1 min-w-0 pr-1">
              <p className="text-[11px] text-gunmetal-muted uppercase tracking-wider font-semibold">Current Price</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="text-3xl font-black text-slate-100 whitespace-nowrap">
                  {formatCurrency(flight.currentPrice, effectiveCurrency)}
                </span>
                {flight.currency && isPointsCurrency(flight.currency) && (
                  <>
                    <span className="bg-amber-950/60 text-amber-300 border border-amber-800/60 px-2 py-0.5 rounded text-xs font-semibold inline-flex items-center gap-1 flex-shrink-0">
                      <Coins className="w-3 h-3 text-amber-400" /> {flight.currency}
                    </span>
                    {flight.taxesAmount !== null && flight.taxesAmount !== undefined && flight.taxesAmount > 0 && (
                      <span className="text-xs font-mono font-semibold text-slate-300 whitespace-nowrap">
                        +{formatCurrency(flight.taxesAmount, flight.taxesCurrency || settings?.currency || 'USD')} taxes/fees
                      </span>
                    )}
                  </>
                )}
                {!isBooked && !isManualMode && !isFlightNumMode && currentPriceAirline && (
                  <AirlineBadge
                    code={currentPriceAirline.code}
                    flightNumber={currentPriceAirline.flightNumber}
                    showFlightNumber={false}
                    size="xs"
                  />
                )}
              </div>
              {paxCount > 1 && flight.currentPrice > 0 && (
                <p className="text-[11px] font-mono text-gunmetal-muted mt-0.5">
                  per person · {formatCurrency(flight.currentPrice * paxCount, effectiveCurrency)} total ({paxCount} adults)
                </p>
              )}
            </div>

            <div className="text-right flex-shrink-0">
              <p className="text-sm font-bold text-slate-200 whitespace-nowrap">
                <span className="text-gunmetal-muted font-semibold">{benchmarkLabel}:</span>{' '}
                {formatCurrency(benchmarkPrice, effectiveCurrency)}
              </p>
              {showExtrasBreakdown && (
                <p className="text-[11px] font-mono text-gunmetal-muted whitespace-nowrap mt-0.5">
                  Paid:{' '}
                  {formatCurrency(
                    paxCount > 1
                      ? purchaseBreakdown.groupTotalPaid
                      : purchaseBreakdown.perPersonTotalPaid,
                    effectiveCurrency
                  )}
                  {paxCount > 1 ? ' total' : ''} (
                  {formatCurrency(
                    paxCount > 1
                      ? purchaseBreakdown.groupExtras
                      : purchaseBreakdown.perPersonExtras,
                    effectiveCurrency
                  )}{' '}
                  extras)
                </p>
              )}
              {delta !== 0 && (
                <div className={`text-sm font-bold flex items-center justify-end whitespace-nowrap ${isDrop ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {isDrop ? '▼' : '▲'} {formatCurrency(Math.abs(delta), effectiveCurrency)}
                </div>
              )}
              {!isPast && (
                <div className="flex justify-end mt-1.5 whitespace-nowrap">
                  <FlightTargetAlertChip flight={flight} settings={settings} size="sm" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <FlightActionBar
        flight={flight}
        settings={settings}
        onRefresh={onRefresh}
        onActionError={onActionError}
        onActionWarning={onActionWarning}
        onShowHistory={handleOpenHistory}
        onEdit={onEdit}
        onConvertToBooked={onConvertToBooked}
        onOpenManualCheck={onOpenManualCheck}
        onRebook={onRebook}
        onDelete={onDelete}
        variant="card"
        isHistoryHovered={isTopHovered}
      />
    </div>
  );
}

function areFlightCardPropsEqual(prev: Props, next: Props): boolean {
  return (
    prev.flight === next.flight &&
    areCardDisplaySettingsEqual(prev.settings, next.settings) &&
    prev.onRefresh === next.onRefresh &&
    prev.onActionError === next.onActionError &&
    prev.onActionWarning === next.onActionWarning &&
    prev.onShowHistory === next.onShowHistory &&
    prev.onEdit === next.onEdit &&
    prev.onConvertToBooked === next.onConvertToBooked &&
    prev.onOpenManualCheck === next.onOpenManualCheck &&
    prev.onRebook === next.onRebook &&
    prev.onDelete === next.onDelete
  );
}

export default memo(FlightCard, areFlightCardPropsEqual);