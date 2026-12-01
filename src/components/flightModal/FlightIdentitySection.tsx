'use client';

import { useState } from 'react';
import { Loader2, AlertTriangle, Search, HelpCircle } from 'lucide-react';
import type { TrackedFlightLeg } from '@/types';
import type { ItineraryType } from './useFlightModalState';
import ItineraryStructureToggle from './ItineraryStructureToggle';
import ConnectingLegsSection from './ConnectingLegsSection';
import RouteLookupBanners from './RouteLookupBanners';
import ScheduledTimesCollapse from './ScheduledTimesCollapse';
import AirlineTagInput from '../common/AirlineTagInput';
import Tooltip from '../common/Tooltip';
import { checkLoyaltyCarrierCompatibility } from '@/utils/loyaltyPrograms';
import { isPointsCurrency } from '@/utils/format';
import { normalizeAirlineCode, isValidAirlineCode } from '@/utils/airline';
import type { DetectedRouteCandidate, RouteAlertState } from '@/hooks/useRouteLookup';

interface Props {
  itineraryType: ItineraryType;
  airline: string;
  bookingAirline: string;
  flightNumber: string;
  legs: TrackedFlightLeg[];
  departureDate: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  minDepartureDate: string;
  showRouteDetails: boolean;
  routeLookupLoading: boolean;
  routeAlert: RouteAlertState;
  detectedRoute: DetectedRouteCandidate | null;
  detectedRoutes: DetectedRouteCandidate[];
  currentOrigin: string;
  currentDestination: string;
  isBooked: boolean;
  isPoints?: boolean;
  currency?: string;
  onItineraryTypeChange: (type: ItineraryType) => void;
  onAirlineChange: (val: string) => void;
  onAirlineDraftChange?: (draft: string) => void;
  onBookingAirlineChange: (val: string) => void;
  onBookingAirlineDraftChange?: (draft: string) => void;
  onFlightNumberChange: (val: string) => void;
  onDepartureDateChange: (val: string) => void;
  onDepartureTimeChange: (val: string) => void;
  onArrivalTimeChange: (val: string) => void;
  onArrivalDayOffsetChange: (val: number) => void;
  onShowRouteDetailsChange: (val: boolean) => void;
  onSelectRouteCandidate: (index: number) => void;
  onAdoptRoute: (index?: number) => void;
  onFieldBlurLookup: () => void;
  onManualLookup: () => void;
  onAddLayoverLeg: () => void;
  onUpdateLayoverLeg: (index: number, patch: Partial<TrackedFlightLeg>) => void;
  onRemoveLayoverLeg: (index: number) => void;
  onClearLayovers: () => void;
}

export default function FlightIdentitySection({
  itineraryType,
  airline,
  bookingAirline,
  flightNumber,
  legs,
  departureDate,
  departureTime,
  arrivalTime,
  arrivalDayOffset,
  minDepartureDate,
  showRouteDetails,
  routeLookupLoading,
  routeAlert,
  detectedRoute,
  detectedRoutes,
  currentOrigin,
  currentDestination,
  isPoints = false,
  currency,
  onItineraryTypeChange,
  onAirlineChange,
  onAirlineDraftChange,
  onBookingAirlineChange,
  onBookingAirlineDraftChange,
  onFlightNumberChange,
  onDepartureDateChange,
  onDepartureTimeChange,
  onArrivalTimeChange,
  onArrivalDayOffsetChange,
  onShowRouteDetailsChange,
  onSelectRouteCandidate,
  onAdoptRoute,
  onFieldBlurLookup,
  onManualLookup,
  onAddLayoverLeg,
  onUpdateLayoverLeg,
  onRemoveLayoverLeg,
  onClearLayovers,
}: Props) {
  const isMultiLeg = itineraryType === 'layover' || legs.length >= 2;
  const [draftAirline, setDraftAirline] = useState('');
  const [draftBookingAirline, setDraftBookingAirline] = useState('');

  const resolveEffectiveCarrier = (committed: string, draft: string): string => {
    if (committed.trim()) return committed.trim().toUpperCase();
    const raw = draft.trim();
    if (!raw) return '';
    const norm = normalizeAirlineCode(raw);
    if (norm !== 'UN' && isValidAirlineCode(norm)) return norm;
    const upper = raw.toUpperCase();
    return isValidAirlineCode(upper) ? upper : '';
  };

  const effectiveAirline = resolveEffectiveCarrier(airline, draftAirline);
  const effectiveBookingAirline = resolveEffectiveCarrier(bookingAirline, draftBookingAirline);
  const canLookup = effectiveAirline.length >= 2 && flightNumber.trim().replace(/\D/g, '').length >= 1;
  const activePointsMode = isPoints || isPointsCurrency(currency);
  const loyaltyCheck = activePointsMode
    ? checkLoyaltyCarrierCompatibility(currency, effectiveAirline, effectiveBookingAirline)
    : { hasWarning: false, program: null, message: null };

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Flight Details
        </label>
        {!isMultiLeg && routeLookupLoading && (
          <span className="flex items-center gap-1.5 text-xs text-sky-400 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Detecting route...</span>
          </span>
        )}
      </div>

      <ItineraryStructureToggle
        value={isMultiLeg ? 'layover' : 'nonstop'}
        onChange={onItineraryTypeChange}
        ariaLabel="Itinerary structure"
      />

      {isMultiLeg ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Departure Date *
              </label>
              <input
                required
                type="date"
                min={minDepartureDate}
                value={departureDate}
                onChange={(e) => onDepartureDateChange(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Booking Carrier (Optional)
                </label>
                <Tooltip
                  align="left"
                  content={
                    <div className="max-w-[275px] whitespace-normal text-left leading-relaxed font-normal">
                      <strong className="text-white font-semibold block mb-0.5">Ticketing / Codeshare Carrier</strong>
                      Optional carrier you booked the connecting ticket through if different from the operating airlines.
                    </div>
                  }
                >
                  <HelpCircle className="w-3.5 h-3.5 text-gunmetal-muted hover:text-slate-200 cursor-help" />
                </Tooltip>
              </div>
              <AirlineTagInput
                value={bookingAirline}
                onChange={onBookingAirlineChange}
                onDraftChange={(draft) => {
                  setDraftBookingAirline(draft);
                  onBookingAirlineDraftChange?.(draft);
                }}
                maxTags={1}
                placeholder={legs[0]?.airline ? `Defaults to ${legs[0].airline}` : 'Defaults to Leg 1 Carrier'}
              />
            </div>
          </div>

          <ConnectingLegsSection
            legs={legs}
            departureDate={departureDate}
            onUpdateLeg={onUpdateLayoverLeg}
            onAddLeg={onAddLayoverLeg}
            onRemoveLeg={onRemoveLayoverLeg}
            onClearLayovers={onClearLayovers}
          />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Carrier *
                </label>
                <Tooltip
                  align="left"
                  content={
                    <div className="max-w-[260px] whitespace-normal text-left leading-relaxed font-normal">
                      <strong className="text-white font-semibold block mb-0.5">Airline Flying the Plane</strong>
                      The airline operating the aircraft and flight number (for example, if your flight is DL 523, Delta is the Carrier).
                    </div>
                  }
                >
                  <HelpCircle className="w-3.5 h-3.5 text-gunmetal-muted hover:text-slate-200 cursor-help" />
                </Tooltip>
              </div>
              <AirlineTagInput
                value={airline}
                onChange={onAirlineChange}
                onDraftChange={(draft) => {
                  setDraftAirline(draft);
                  onAirlineDraftChange?.(draft);
                }}
                onBlur={onFieldBlurLookup}
                maxTags={1}
                placeholder="e.g. DL, AS, or Delta"
              />
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Airline operating the plane you actually fly on.
              </span>
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Booking Carrier (Optional)
                </label>
                <Tooltip
                  align="left"
                  content={
                    <div className="max-w-[275px] whitespace-normal text-left leading-relaxed font-normal">
                      <strong className="text-white font-semibold block mb-0.5">Where You Booked (Partner / Codeshare)</strong>
                      Only needed if you bought the ticket or redeemed miles through a different airline than the one flying the plane (e.g. booking a British Airways flight with AA miles). Leave blank if booked directly.
                    </div>
                  }
                >
                  <HelpCircle className="w-3.5 h-3.5 text-gunmetal-muted hover:text-slate-200 cursor-help" />
                </Tooltip>
              </div>
              <AirlineTagInput
                value={bookingAirline}
                onChange={onBookingAirlineChange}
                onDraftChange={(draft) => {
                  setDraftBookingAirline(draft);
                  onBookingAirlineDraftChange?.(draft);
                }}
                maxTags={1}
                placeholder={effectiveAirline ? `Defaults to ${effectiveAirline}` : 'Defaults to Carrier'}
              />
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Where you booked, if different from Carrier (defaults to Carrier).
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Flight Number *
              </label>
              <div className="relative">
                <input
                  required
                  pattern="\d+"
                  placeholder="e.g. 523"
                  value={flightNumber}
                  onChange={(e) => onFlightNumberChange(e.target.value)}
                  onBlur={onFieldBlurLookup}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onManualLookup();
                    }
                  }}
                  className="w-full min-h-[44px] sm:min-h-[38px] pl-3 pr-10 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-zinc-500 font-mono"
                />
                <button
                  type="button"
                  disabled={!canLookup || routeLookupLoading}
                  onClick={onManualLookup}
                  title="Look up scheduled route now"
                  aria-label="Look up scheduled route"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-sky-300 transition-colors disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                >
                  {routeLookupLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Departure Date *
              </label>
              <div className="relative">
                <input
                  required
                  type="date"
                  min={minDepartureDate}
                  value={departureDate}
                  onChange={(e) => onDepartureDateChange(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
                />
              </div>
            </div>
          </div>

          {loyaltyCheck.hasWarning && loyaltyCheck.message && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-950/35 border border-amber-700/60 text-xs text-amber-200 animate-in fade-in duration-150">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-semibold text-amber-100">Carrier &amp; Miles Notice: </span>
                {loyaltyCheck.message}
              </div>
            </div>
          )}

          <RouteLookupBanners
            routeAlert={routeAlert}
            detectedRoute={detectedRoute}
            detectedRoutes={detectedRoutes}
            airline={airline}
            effectiveAirline={effectiveAirline}
            flightNumber={flightNumber}
            currentOrigin={currentOrigin}
            currentDestination={currentDestination}
            onSelectRouteCandidate={onSelectRouteCandidate}
            onAdoptRoute={onAdoptRoute}
          />

          <div className="pt-2 border-t border-gunmetal-border/70">
            <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showRouteDetails}
                onChange={(e) => onShowRouteDetailsChange(e.target.checked)}
                className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
              />
              <span className="font-medium">
                Specify route details manually (origin &amp; destination airport)
              </span>
            </label>
          </div>
        </>
      )}

      <ScheduledTimesCollapse
        isMultiLeg={isMultiLeg}
        departureTime={departureTime}
        arrivalTime={arrivalTime}
        arrivalDayOffset={arrivalDayOffset}
        onDepartureTimeChange={onDepartureTimeChange}
        onArrivalTimeChange={onArrivalTimeChange}
        onArrivalDayOffsetChange={onArrivalDayOffsetChange}
      />
    </div>
  );
}