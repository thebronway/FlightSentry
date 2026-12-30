'use client';

import { Flight, Settings } from '@/types';
import { X, RotateCcw, RefreshCw, ShoppingBag, ArrowRight, Pencil, Pause, Play, Compass, PlaneTakeoff, Plus } from 'lucide-react';
import GoogleIcon from '../common/GoogleIcon';
import KayakIcon from '../common/KayakIcon';
import Tooltip from '../common/Tooltip';
import RoutePairPills from '../common/RoutePairPills';
import FlightStatusBadges from '../flightCardShared/FlightStatusBadges';
import { getAirlineTheme, getGoogleFlightsUrl } from '@/utils/airline';
import { getKayakFlightsUrl } from '@/utils/kayakUrl';
import { formatFlexDateSpan, formatShortFlexDate, normalizeDepartureFlexDays, resolveEffectiveVerificationDate, resolveWinningFlexDate } from '@/utils/flexDates';
import { parseFlightLegs } from '@/utils/flightLegs';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { isPointsCurrency } from '@/utils/format';
import { isBookedFlight } from '@/utils/flightHelpers';
import HistoryActionsMenu from './HistoryActionsMenu';

interface Props {
  flight: Flight;
  settings?: Settings | null;
  isFlightNumMode: boolean;
  isActionBusy?: boolean;
  isRevertingRoute?: boolean;
  onClose: () => void;
  onCheckNow?: () => void;
  onTogglePause?: () => void;
  onEdit?: () => void;
  onConvertToBooked?: () => void;
  onWatchSpecificFlight?: () => void;
  onRevertToRouteWatch?: () => void;
  onOpenManualEntry?: () => void;
  onOpenRebook?: () => void;
}

export default function HistoryModalHeader({
  flight,
  settings,
  isFlightNumMode,
  isActionBusy = false,
  isRevertingRoute = false,
  onClose,
  onCheckNow,
  onTogglePause,
  onEdit,
  onConvertToBooked,
  onWatchSpecificFlight,
  onRevertToRouteWatch,
  onOpenManualEntry,
  onOpenRebook,
}: Props) {
  const isPast = flight.status === 'Past';
  const isPurchased = isBookedFlight(flight);
  const isManualOrPoints = flight.isManual === 1 || isPointsCurrency(flight.currency);
  const canRunLiveCheck = !isPast && !isManualOrPoints && flight.isPaused !== 1;
  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const timeFormat = settings?.timeFormat || '12h';

  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    searchMode: flight.searchMode,
  });
  const winningFlex = flexDays > 0 ? resolveWinningFlexDate(flight) : null;
  const effectiveDepartureDate = resolveEffectiveVerificationDate(flight);
  const verificationFlight =
    effectiveDepartureDate !== flight.departureDate
      ? { ...flight, departureDate: effectiveDepartureDate }
      : flight;
  const googleFlightsUrl = getGoogleFlightsUrl(verificationFlight, settings?.currency);
  const kayakFlightsUrl = getKayakFlightsUrl(verificationFlight, settings?.currency);

  const trackedLegs = isFlightNumMode ? parseFlightLegs(flight.legs) : [];
  const primaryTheme = isFlightNumMode ? getAirlineTheme(flight.airline) : null;
  const depTime = formatScheduleTime(flight.departureTime, timeFormat);
  const arrTime = formatScheduleTime(flight.arrivalTime, timeFormat);
  const dayOffset =
    typeof flight.arrivalDayOffset === 'number' && flight.arrivalDayOffset > 0
      ? flight.arrivalDayOffset
      : 0;

  return (
    <div className="px-4 py-2.5 sm:px-6 sm:py-3.5 border-b border-gunmetal-border flex items-center justify-between gap-2.5 sm:gap-4 bg-gunmetal-card relative z-20 flex-shrink-0">
      {/* Left: Compact Identity + Status + Inline Desktop Dates */}
      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {isFlightNumMode ? (
          <div className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
            {trackedLegs.length >= 2 ? (
              trackedLegs.map((leg, idx) => {
                const legTheme = getAirlineTheme(leg.airline);
                return (
                  <span
                    key={`${leg.airline}-${leg.flightNumber}-${idx}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    {idx > 0 && <ArrowRight className="w-3 h-3 text-gunmetal-muted flex-shrink-0" />}
                    <span
                      title={`${legTheme.name} · ${leg.origin} → ${leg.destination}`}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs sm:text-sm font-sans font-bold shadow-sm"
                      style={{
                        backgroundColor: `${legTheme.color}15`,
                        borderColor: `${legTheme.color}60`,
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: legTheme.color }}
                      />
                      <span className="text-slate-100">{legTheme.code}</span>
                      <span className="font-mono font-black" style={{ color: legTheme.color }}>
                        {leg.flightNumber}
                      </span>
                    </span>
                  </span>
                );
              })
            ) : primaryTheme ? (
              <span
                title={primaryTheme.name}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs sm:text-sm font-sans font-bold shadow-sm whitespace-nowrap"
                style={{
                  backgroundColor: `${primaryTheme.color}15`,
                  borderColor: `${primaryTheme.color}60`,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: primaryTheme.color }}
                />
                <span className="text-slate-100">{primaryTheme.code}</span>
                <span className="font-mono font-black" style={{ color: primaryTheme.color }}>
                  {flight.flightNumber}
                </span>
              </span>
            ) : null}

            {flight.origin && flight.destination && (
              <RoutePairPills
                origin={flight.origin}
                destination={flight.destination}
                tripType={isRoundTrip ? 'round_trip' : 'one_way'}
                returnOrigin={flight.returnOrigin}
                returnDestination={flight.returnDestination}
                size="sm"
              />
            )}
          </div>
        ) : (
          <RoutePairPills
            origin={flight.origin}
            destination={flight.destination}
            tripType={isRoundTrip ? 'round_trip' : 'one_way'}
            returnOrigin={flight.returnOrigin}
            returnDestination={flight.returnDestination}
            size="sm"
          />
        )}

        <FlightStatusBadges flight={flight} size="xs" align="start" layout="row" />

        {/* Desktop-only inline date readout */}
        <div className="hidden lg:inline-flex items-center gap-2 font-mono text-xs text-slate-300 border-l border-gunmetal-border pl-2.5">
          {isRoundTrip && flight.returnDate ? (
            <>
              <span>
                <span className="text-[10px] font-bold text-sky-400/90 mr-1">OUT</span>
                <span className="text-slate-100 font-semibold">{flight.departureDate}</span>
              </span>
              <span className="text-gunmetal-muted">·</span>
              <span>
                <span className="text-[10px] font-bold text-sky-400/90 mr-1">RET</span>
                <span className="text-slate-100 font-semibold">{flight.returnDate}</span>
              </span>
            </>
          ) : flexDays > 0 ? (
            <>
              <span className="text-slate-100 font-semibold">
                {formatFlexDateSpan(flight.departureDate, flexDays, {
                  direction: flight.departureFlexDirection,
                })}
              </span>
              {winningFlex && (
                <span className="text-emerald-400 font-semibold">
                  · Best: {formatShortFlexDate(winningFlex.date, { includeWeekday: true })}
                </span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-slate-100 font-semibold">{flight.departureDate}</span>
              {depTime && (
                <span className="text-gunmetal-muted inline-flex items-center gap-1">
                  <span>· {depTime}</span>
                  {arrTime && (
                    <>
                      <ArrowRight className="w-2.5 h-2.5" />
                      <span>{arrTime}</span>
                      {dayOffset > 0 && (
                        <span className="text-[10px] font-bold text-amber-400">+{dayOffset}</span>
                      )}
                    </>
                  )}
                </span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Right: Uniform Desktop Icon Toolbar (md+) | Unified Mobile Actions Menu (< md) | Close */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {/* Desktop (md+): All actions as uniform icon buttons with tooltips */}
        <div className="hidden md:flex items-center gap-1.5">
          {onCheckNow && canRunLiveCheck && (
            <Tooltip
              content={isActionBusy ? 'Checking live price...' : 'Check live price now'}
              align="right"
            >
              <button
                type="button"
                disabled={isActionBusy}
                onClick={onCheckNow}
                aria-label="Check live price now"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-sky-400 hover:text-sky-300 rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isActionBusy ? 'animate-spin' : ''}`} />
              </button>
            </Tooltip>
          )}

          {onTogglePause && !isPast && !isManualOrPoints && (
            <Tooltip
              content={
                flight.isPaused === 1
                  ? 'Resume automated price checks'
                  : 'Pause automated price checks'
              }
              align="right"
            >
              <button
                type="button"
                disabled={isActionBusy}
                onClick={onTogglePause}
                aria-label={flight.isPaused === 1 ? 'Resume checks' : 'Pause checks'}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-amber-400 hover:text-amber-300 rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
              >
                {flight.isPaused === 1 ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
              </button>
            </Tooltip>
          )}

          {onEdit && (
            <Tooltip content="Edit flight details & preferences" align="right">
              <button
                type="button"
                onClick={onEdit}
                aria-label="Edit flight"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-purple-400 hover:text-purple-300 rounded-md shadow-sm transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </Tooltip>
          )}

          {onWatchSpecificFlight &&
            !isPurchased &&
            !isPast &&
            !isFlightNumMode &&
            !isManualOrPoints && (
              <Tooltip content="Watch specific flight (keep route alternatives)" align="right">
                <button
                  type="button"
                  onClick={onWatchSpecificFlight}
                  aria-label="Watch specific flight"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-sky-400 hover:text-sky-300 rounded-md shadow-sm transition-colors cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                </button>
              </Tooltip>
            )}

          {onRevertToRouteWatch &&
            !isPurchased &&
            !isPast &&
            isFlightNumMode &&
            !isManualOrPoints && (
              <Tooltip
                content={
                  isRevertingRoute
                    ? 'Reverting to route watch...'
                    : 'Revert to watching all flights on route'
                }
                align="right"
              >
                <button
                  type="button"
                  disabled={isRevertingRoute || isActionBusy}
                  onClick={onRevertToRouteWatch}
                  aria-label="Revert to route watch"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-sky-400 hover:text-sky-300 rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <PlaneTakeoff className="w-4 h-4" />
                </button>
              </Tooltip>
            )}

          {onConvertToBooked && !isPurchased && !isPast && (
            <Tooltip content="Convert to Booked (I bought this flight)" align="right">
              <button
                type="button"
                onClick={onConvertToBooked}
                aria-label="Convert to Booked"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-300 hover:text-emerald-100 rounded-md shadow-sm transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
              </button>
            </Tooltip>
          )}

          {onOpenRebook && isPurchased && (
            <Tooltip content="Log rebook / fare credit" align="right">
              <button
                type="button"
                onClick={onOpenRebook}
                aria-label="Log rebook"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-emerald-400 hover:text-emerald-300 rounded-md shadow-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </Tooltip>
          )}

          {onOpenManualEntry && (
            <Tooltip content="Log manual price check" align="right">
              <button
                type="button"
                onClick={onOpenManualEntry}
                aria-label="Log manual price entry"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-emerald-400 hover:text-emerald-300 rounded-md shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </Tooltip>
          )}

          {/* Compact [G | K] verification icon pair */}
          <div className="inline-flex items-center rounded-md border border-gunmetal-border bg-gunmetal-canvas divide-x divide-gunmetal-border shadow-sm">
            <Tooltip content="Verify on Google Flights" align="right">
              <a
                href={googleFlightsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Verify on Google Flights"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-slate-300 hover:text-[#4285F4] hover:bg-[#4285F4]/15 rounded-l-md transition-colors"
              >
                <GoogleIcon className="w-3.5 h-3.5" />
              </a>
            </Tooltip>
            <Tooltip content="Verify on KAYAK" align="right">
              <a
                href={kayakFlightsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Verify on KAYAK"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-slate-300 hover:text-[#FF690F] hover:bg-[#FF690F]/15 rounded-r-md transition-colors"
              >
                <KayakIcon className="w-3.5 h-3.5" />
              </a>
            </Tooltip>
          </div>
        </div>

        {/* Mobile (< md): Clearly labeled Actions dropdown holding all labeled items */}
        <HistoryActionsMenu
          canRunLiveCheck={canRunLiveCheck}
          isPaused={flight.isPaused === 1}
          isPast={isPast}
          isPurchased={isPurchased}
          isFlightNumMode={isFlightNumMode}
          isManualOrPoints={isManualOrPoints}
          isActionBusy={isActionBusy}
          isRevertingRoute={isRevertingRoute}
          googleFlightsUrl={googleFlightsUrl}
          kayakFlightsUrl={kayakFlightsUrl}
          onCheckNow={onCheckNow}
          onConvertToBooked={onConvertToBooked}
          onOpenRebook={onOpenRebook}
          onEdit={onEdit}
          onTogglePause={onTogglePause}
          onWatchSpecificFlight={onWatchSpecificFlight}
          onRevertToRouteWatch={onRevertToRouteWatch}
          onOpenManualEntry={onOpenManualEntry}
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close history modal"
          className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] -mr-1 inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors flex-shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}