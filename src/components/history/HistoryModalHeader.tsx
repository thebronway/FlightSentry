'use client';

import { useMemo } from 'react';
import { Flight, Settings } from '@/types';
import { X, Plus, RotateCcw, Coins, RefreshCw, Pencil, Pause, Play, ShoppingBag, Compass, PlaneTakeoff } from 'lucide-react';
import AirlineBadge from '../common/AirlineBadge';
import DegradedFilterBadge from '../common/DegradedFilterBadge';
import GoogleIcon from '../common/GoogleIcon';
import FlightRouteDisplay from '../flightCardShared/FlightRouteDisplay';
import FlightStatusBadges from '../flightCardShared/FlightStatusBadges';
import FlightCabinBadges from '../flightCardShared/FlightCabinBadges';
import FlightTravelerBadges from '../flightCardShared/FlightTravelerBadges';
import FlightTargetAlertChip from '../flightCardShared/FlightTargetAlertChip';
import { getGoogleFlightsUrl, getOperatingAirlines } from '@/utils/airline';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { isBookedFlight } from '@/utils/flightHelpers';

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
  const operatingAirlines = useMemo(() => getOperatingAirlines(flight), [flight]);
  const googleFlightsUrl = getGoogleFlightsUrl(flight, settings?.currency);

  return (
    <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-gunmetal-border flex flex-col lg:flex-row lg:items-start justify-between gap-3.5 sm:gap-4 bg-gunmetal-card z-10 flex-shrink-0">
      <div className="min-w-0 flex-1 space-y-2.5">
        {/* Status Badges Row Above Flight / Route */}
        <div className="flex items-center justify-between gap-3">
          <FlightStatusBadges flight={flight} size="sm" align="start" layout="row" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history modal"
            className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center -mr-2 -mt-1 text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Flight / Route Display */}
        <div className="min-w-0">
          <FlightRouteDisplay
            flight={flight}
            variant="card"
            timeFormat={settings?.timeFormat || '12h'}
            inlineTime
          />
        </div>

        {/* Operating Airlines Bubble Row (Route Mode) */}
        {!isPurchased && !isFlightNumMode && operatingAirlines.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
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

        {/* Cabin, Fare Restrictions, Points Currency & Notification Target Badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          <FlightCabinBadges flight={flight} size="sm" showRebookSavings showPnr />
          {flight.currency && isPointsCurrency(flight.currency) && (
            <>
              <span className="bg-amber-950/60 text-amber-300 border border-amber-800/60 px-2 py-0.5 rounded text-xs font-semibold inline-flex items-center gap-1 flex-shrink-0">
                <Coins className="w-3 h-3 text-amber-400" /> {flight.currency}
              </span>
              {flight.taxesAmount !== null && flight.taxesAmount !== undefined && flight.taxesAmount > 0 && (
                <span className="bg-gunmetal-canvas text-slate-200 border border-gunmetal-border px-2 py-0.5 rounded text-xs font-mono font-semibold flex-shrink-0">
                  +{formatCurrency(flight.taxesAmount, flight.taxesCurrency || settings?.currency || 'USD')} taxes/fees
                </span>
              )}
            </>
          )}
          <FlightTargetAlertChip flight={flight} settings={settings} size="sm" />
        </div>

        <FlightTravelerBadges flight={flight} size="sm" align="left" />

        <DegradedFilterBadge
          degradedFilters={flight.latestDegradedFilters}
          size="sm"
          align="left"
        />
      </div>

      {/* Action Buttons + Top-Right Pinned Desktop Close Button */}
      <div className="flex items-start justify-end gap-2 flex-shrink-0 w-full lg:w-auto">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center lg:justify-end gap-2 w-full lg:w-auto lg:max-w-[490px]">
        {onCheckNow && canRunLiveCheck && (
          <button
            type="button"
            disabled={isActionBusy}
            onClick={onCheckNow}
            title="Check live price now"
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 flex-shrink-0 ${isActionBusy ? 'animate-spin' : ''}`} />
            <span>{isActionBusy ? 'Checking...' : 'Check Now'}</span>
          </button>
        )}

        {onTogglePause && !isPast && !isManualOrPoints && (
          <button
            type="button"
            disabled={isActionBusy}
            onClick={onTogglePause}
            title={flight.isPaused === 1 ? 'Resume automated price checks' : 'Pause automated price checks'}
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {flight.isPaused === 1 ? (
              <Play className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            ) : (
              <Pause className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            )}
            <span>{flight.isPaused === 1 ? 'Resume' : 'Pause'}</span>
          </button>
        )}

        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            title="Edit flight details & preferences"
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-purple-400 flex-shrink-0" />
            <span>Edit</span>
          </button>
        )}

        {onWatchSpecificFlight && !isPurchased && !isPast && !isFlightNumMode && !isManualOrPoints && (
          <button
            type="button"
            onClick={onWatchSpecificFlight}
            title="Pin a specific flight upfront while continuing to monitor route alternatives"
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
            <span>Watch Flight</span>
          </button>
        )}

        {onRevertToRouteWatch && !isPurchased && !isPast && isFlightNumMode && !isManualOrPoints && (
          <button
            type="button"
            disabled={isRevertingRoute || isActionBusy}
            onClick={onRevertToRouteWatch}
            title="Switch back to watching all flights on this route"
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            <PlaneTakeoff className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
            <span>{isRevertingRoute ? 'Reverting...' : 'Revert to Route'}</span>
          </button>
        )}

        {onConvertToBooked && !isPurchased && !isPast && (
          <button
            type="button"
            onClick={onConvertToBooked}
            title="Convert to Booked (I bought this flight)"
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 hover:text-white rounded-md shadow-sm transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span>Convert to Booked</span>
          </button>
        )}

        {onOpenRebook && isPurchased && (
          <button
            type="button"
            onClick={onOpenRebook}
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span>Log Rebook</span>
          </button>
        )}

        {onOpenManualEntry && (
          <button
            type="button"
            onClick={onOpenManualEntry}
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white rounded-md shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span>Manual Entry</span>
          </button>
        )}

        <a
            href={googleFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Search this itinerary on Google Flights"
            className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-[#4285F4]/15 border border-gunmetal-border text-slate-200 hover:text-[#4285F4] rounded-md shadow-sm transition-colors"
          >
            <GoogleIcon className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Google Flights</span>
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close history modal"
          className="hidden lg:inline-flex min-h-[36px] min-w-[36px] -mt-0.5 -mr-1 items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors flex-shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}