'use client';

import { memo } from 'react';
import { Flight, Settings } from '@/types';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { isBookedFlight } from '@/utils/flightHelpers';
import { areCardDisplaySettingsEqual } from '@/utils/flightMemoCompare';
import { resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { getCurrentPriceAirline } from '@/utils/airline';
import { resolveFlightScraperEngine } from '@/utils/scraperEngine';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { formatFlexDateSpan, formatShortFlexDate, normalizeDepartureFlexDays, resolveWinningFlexDate } from '@/utils/flexDates';
import AirlineBadge from '../common/AirlineBadge';
import DegradedFilterBadge from '../common/DegradedFilterBadge';
import SearchWarningBadge from '../common/SearchWarningBadge';
import ScraperEngineTag from '../common/ScraperEngineTag';
import FlightRouteDisplay from '../flightCardShared/FlightRouteDisplay';
import FlightCabinBadges from '../flightCardShared/FlightCabinBadges';
import FlightTravelerBadges from '../flightCardShared/FlightTravelerBadges';
import FlightStatusBadges from '../flightCardShared/FlightStatusBadges';
import FlightTargetAlertChip from '../flightCardShared/FlightTargetAlertChip';
import FlightActionBar from '../flightCardShared/FlightActionBar';
import { Coins } from 'lucide-react';

interface CondensedFlightRowProps {
  flight: Flight;
  settings?: Settings | null;
  isHistoryHovered: boolean;
  onRefresh: () => void;
  onActionError?: (message: string) => void;
  onActionWarning?: (message: string) => void;
  onShowHistory: (flight: Flight) => void;
  onEdit: (flight: Flight) => void;
  onConvertToBooked?: (flight: Flight) => void;
  onOpenManualCheck?: (flight: Flight) => void;
  onRebook?: (flight: Flight) => void;
  onDelete: (flight: Flight) => void;
  onHoverHistory: (id: number | null) => void;
}

function CondensedFlightRow({
  flight,
  settings,
  isHistoryHovered,
  onRefresh,
  onActionError,
  onActionWarning,
  onShowHistory,
  onEdit,
  onConvertToBooked,
  onOpenManualCheck,
  onRebook,
  onDelete,
  onHoverHistory,
}: CondensedFlightRowProps) {
  const effectiveCurrency = flight.currency || settings?.currency || 'USD';
  const isPast = flight.status === 'Past';
  const isBooked = isBookedFlight(flight);
  const purchaseBreakdown = resolveFlightPurchaseBreakdown(flight);
  const hasPurchasePrice = purchaseBreakdown.hasPurchasePrice;
  const showExtrasBreakdown =
    isBooked && purchaseBreakdown.hasExtras && !isPointsCurrency(flight.currency);
  const benchmarkPrice = isBooked && hasPurchasePrice ? flight.purchasePrice! : flight.baselinePrice;
  const isDrop = flight.currentPrice < benchmarkPrice;
  const delta = benchmarkPrice - flight.currentPrice;
  const isManualMode = flight.isManual === 1 || isPointsCurrency(flight.currency);
  const paxCount = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;
  const currentPriceAirline = getCurrentPriceAirline(flight);
  const scraperEngine = resolveFlightScraperEngine(flight);

  return (
    <tr
      key={flight.id}
      onClick={() => onShowHistory(flight)}
      onMouseEnter={() => onHoverHistory(flight.id)}
      onMouseLeave={() => onHoverHistory(null)}
      className={`hover:bg-gunmetal-canvas/40 transition-colors group/row hover:relative hover:z-10 hover:outline hover:outline-1 hover:-outline-offset-1 cursor-pointer ${
        isPast
          ? 'hover:outline-slate-700/60'
          : isBooked
          ? 'hover:outline-emerald-600'
          : 'hover:outline-sky-600'
      }`}
    >
      {/* 1. Route / Flight Cell */}
      <td
        className={`py-3 px-3 border-l-4 group-last/row:rounded-bl-lg transition-colors ${
          isPast
            ? 'border-l-slate-700/60'
            : isBooked
            ? 'border-l-emerald-500 group-hover/row:border-l-emerald-600'
            : 'border-l-sky-500/70 group-hover/row:border-l-sky-600'
        }`}
      >
        <FlightRouteDisplay flight={flight} variant="condensed" />
      </td>

      {/* 2. Departure Date & Time */}
      <td className="py-3 px-3 text-slate-200 font-medium whitespace-nowrap">
        {(() => {
          const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
          const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
            tripType: isRoundTrip ? 'round_trip' : 'one_way',
            searchMode: flight.searchMode,
          });
          const winningFlex = flexDays > 0 ? resolveWinningFlexDate(flight) : null;
          if (!isRoundTrip && flexDays > 0) {
            return (
              <div className="space-y-0.5 font-mono">
                <div className="text-xs text-slate-200 font-semibold">
                  {formatFlexDateSpan(flight.departureDate, flexDays, {
                    direction: flight.departureFlexDirection,
                  })}
                </div>
                {winningFlex && (
                  <div className="text-[11px] text-emerald-400 font-semibold">
                    Best: {formatShortFlexDate(winningFlex.date, { includeWeekday: true })}
                  </div>
                )}
              </div>
            );
          }

          const fmt = settings?.timeFormat || '12h';
          const dep = formatScheduleTime(flight.departureTime, fmt);
          const arr = formatScheduleTime(flight.arrivalTime, fmt);
          const offset =
            typeof flight.arrivalDayOffset === 'number' && flight.arrivalDayOffset > 0
              ? flight.arrivalDayOffset
              : 0;
          const retDep = formatScheduleTime(flight.returnDepartureTime, fmt);
          const retArr = formatScheduleTime(flight.returnArrivalTime, fmt);
          const retOffset =
            typeof flight.returnArrivalDayOffset === 'number' && flight.returnArrivalDayOffset > 0
              ? flight.returnArrivalDayOffset
              : 0;

          return (
            <div className="space-y-1">
              <div>
                {isRoundTrip && (
                  <span className="text-[10px] font-mono font-bold text-sky-400/90 mr-1.5">
                    OUT
                  </span>
                )}
                <span>{flight.departureDate}</span>
                {dep && (
                  <div className="text-[11px] font-mono text-gunmetal-muted mt-0.5">
                    {dep}
                    {arr ? ` → ${arr}` : ''}
                    {arr && offset > 0 && (
                      <sup
                        title={`Arrives ${offset} day${offset > 1 ? 's' : ''} later`}
                        className="text-[10px] font-bold text-amber-400 ml-1.5 -top-[0.25em]"
                      >
                        +{offset}
                      </sup>
                    )}
                  </div>
                )}
              </div>

              {isRoundTrip && flight.returnDate && (
                <div className="pt-1 border-t border-gunmetal-border/50">
                  <span className="text-[10px] font-mono font-bold text-sky-400/90 mr-1.5">
                    RET
                  </span>
                  <span>{flight.returnDate}</span>
                  {retDep && (
                    <div className="text-[11px] font-mono text-gunmetal-muted mt-0.5">
                      {retDep}
                      {retArr ? ` → ${retArr}` : ''}
                      {retArr && retOffset > 0 && (
                        <sup
                          title={`Arrives ${retOffset} day${retOffset > 1 ? 's' : ''} later`}
                          className="text-[10px] font-bold text-amber-400 ml-1.5 -top-[0.25em]"
                        >
                          +{retOffset}
                        </sup>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </td>

      {/* 3. Cabin & Tier */}
      <td className="py-3 px-3">
        <div className="space-y-1">
          <FlightCabinBadges
            flight={flight}
            size="xs"
            showRebookSavings={true}
            showPnr={false}
          />
          <FlightTravelerBadges flight={flight} size="xs" align="left" />
          {(scraperEngine || flight.latestDegradedFilters || flight.latestSearchWarnings) && (
            <div className="flex flex-wrap items-center gap-1">
              <ScraperEngineTag engine={scraperEngine} size="xs" align="left" />
              <DegradedFilterBadge
                degradedFilters={flight.latestDegradedFilters}
                size="xs"
                align="left"
              />
              <SearchWarningBadge searchWarnings={flight.latestSearchWarnings} size="xs" />
            </div>
          )}
        </div>
      </td>

      {/* 4. Current Price */}
      <td className="py-3 px-3 whitespace-nowrap">
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="font-black text-slate-100">
            {formatCurrency(flight.currentPrice, effectiveCurrency)}
          </span>
          {!isBooked && !isManualMode && currentPriceAirline && (
            <AirlineBadge
              code={currentPriceAirline.code}
              flightNumber={currentPriceAirline.flightNumber}
              showFlightNumber={false}
              size="xs"
            />
          )}
        </div>
        {paxCount > 1 && flight.currentPrice > 0 && (
          <div className="text-[10px] font-mono text-gunmetal-muted mt-0.5">
            /person · {formatCurrency(flight.currentPrice * paxCount, effectiveCurrency)} total
          </div>
        )}
        {flight.currency && isPointsCurrency(flight.currency) && (
          <div className="mt-0.5 flex flex-col items-start gap-0.5">
            <span className="bg-amber-950/60 text-amber-300 border border-amber-800/60 px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1">
              <Coins className="w-3 h-3 text-amber-400" /> {flight.currency}
            </span>
            {flight.taxesAmount !== null && flight.taxesAmount !== undefined && flight.taxesAmount > 0 && (
              <span className="text-[11px] font-mono text-slate-300">
                +{formatCurrency(flight.taxesAmount, flight.taxesCurrency || settings?.currency || 'USD')} taxes/fees
              </span>
            )}
          </div>
        )}
        {delta !== 0 && (
          <div className="mt-0.5">
            <span className={`text-xs font-semibold ${isDrop ? 'text-emerald-400' : 'text-rose-400'} block`}>
              {isDrop ? '▼' : '▲'} {formatCurrency(Math.abs(delta), effectiveCurrency)}
            </span>
          </div>
        )}
      </td>

      {/* 5. Baseline & Notifications */}
      <td className="py-3 px-3 text-gunmetal-muted whitespace-nowrap">
        <div className="space-y-1">
          <span className="text-slate-200 font-medium block text-xs">
            <span className="text-[11px] text-gunmetal-muted font-normal mr-1">
              {isBooked ? (showExtrasBreakdown ? 'Base:' : 'Paid:') : 'Initial:'}
            </span>
            {formatCurrency(benchmarkPrice, effectiveCurrency)}
          </span>
          {showExtrasBreakdown && (
            <span className="text-[10px] font-mono text-gunmetal-muted block">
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
            </span>
          )}
          <FlightTargetAlertChip flight={flight} settings={settings} size="xs" />
        </div>
      </td>

      {/* 6. Status */}
      <td className="py-3 px-3 whitespace-nowrap">
        <FlightStatusBadges flight={flight} size="xs" align="start" layout="column" />
      </td>

      {/* 7. Actions */}
      <td
        onClick={e => e.stopPropagation()}
        onMouseEnter={() => onHoverHistory(null)}
        onMouseLeave={() => onHoverHistory(flight.id)}
        className="py-3 px-3 whitespace-nowrap cursor-default group-last/row:rounded-br-lg"
      >
        <FlightActionBar
          flight={flight}
          settings={settings}
          onRefresh={onRefresh}
          onActionError={onActionError}
          onActionWarning={onActionWarning}
          onShowHistory={() => onShowHistory(flight)}
          onEdit={onEdit}
          onConvertToBooked={onConvertToBooked}
          onOpenManualCheck={onOpenManualCheck}
          onRebook={onRebook}
          onDelete={onDelete}
          variant="condensed"
          isHistoryHovered={isHistoryHovered}
        />
      </td>
    </tr>
  );
}

function areCondensedRowPropsEqual(
  prev: CondensedFlightRowProps,
  next: CondensedFlightRowProps
): boolean {
  return (
    prev.flight === next.flight &&
    prev.isHistoryHovered === next.isHistoryHovered &&
    areCardDisplaySettingsEqual(prev.settings, next.settings) &&
    prev.onRefresh === next.onRefresh &&
    prev.onActionError === next.onActionError &&
    prev.onActionWarning === next.onActionWarning &&
    prev.onShowHistory === next.onShowHistory &&
    prev.onEdit === next.onEdit &&
    prev.onConvertToBooked === next.onConvertToBooked &&
    prev.onOpenManualCheck === next.onOpenManualCheck &&
    prev.onRebook === next.onRebook &&
    prev.onDelete === next.onDelete &&
    prev.onHoverHistory === next.onHoverHistory
  );
}

export default memo(CondensedFlightRow, areCondensedRowPropsEqual);