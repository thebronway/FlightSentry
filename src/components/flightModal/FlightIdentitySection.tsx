'use client';

import { useState, useEffect } from 'react';
import { Loader2, CheckCircle2, AlertTriangle, Search, GitBranch, ArrowRight, HelpCircle, Plane, Clock, ChevronDown } from 'lucide-react';
import type { TrackedFlightLeg } from '@/types';
import type { ItineraryType } from './useFlightModalState';
import ConnectingLegsSection from './ConnectingLegsSection';
import AirlineTagInput from '../common/AirlineTagInput';
import Tooltip from '../common/Tooltip';
import { checkLoyaltyCarrierCompatibility } from '@/utils/airlineThemes';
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
  isBooked,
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
  const hasSavedTimes = Boolean(departureTime || arrivalTime);
  const [isTimesExpanded, setIsTimesExpanded] = useState(hasSavedTimes);

  useEffect(() => {
    if (hasSavedTimes) {
      setIsTimesExpanded(true);
    }
  }, [hasSavedTimes]);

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

      {/* Explicit Nonstop vs Layover Segmented Toggle */}
      <div>
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted mb-1.5">
          Itinerary Structure
        </span>
        <div
          role="group"
          aria-label="Itinerary structure"
          className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 rounded-lg bg-gunmetal-canvas border border-gunmetal-border"
        >
          <button
            type="button"
            onClick={() => onItineraryTypeChange('nonstop')}
            className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              !isMultiLeg
                ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-200'
            }`}
          >
            <Plane className={`w-3.5 h-3.5 ${!isMultiLeg ? 'text-sky-400' : 'text-gunmetal-muted'}`} />
            <span>Nonstop / Direct Flight</span>
          </button>

          <button
            type="button"
            onClick={() => onItineraryTypeChange('layover')}
            className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isMultiLeg
                ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-200'
            }`}
          >
            <GitBranch className={`w-3.5 h-3.5 ${isMultiLeg ? 'text-sky-400' : 'text-gunmetal-muted'}`} />
            <span>Layover / Connecting</span>
          </button>
        </div>
      </div>

      {isMultiLeg ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Departure Date */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Departure Date *
              </label>
              <input
                required
                type="date"
                min={minDepartureDate}
                value={departureDate}
                onChange={e => onDepartureDateChange(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
              />
            </div>

            {/* Booking Carrier (Optional) */}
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
                onDraftChange={draft => {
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
        {/* Operating Carrier */}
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
            onDraftChange={draft => {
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

        {/* Booking Carrier (Optional) */}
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
            onDraftChange={draft => {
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

        {/* Flight Number */}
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
              onChange={e => onFlightNumberChange(e.target.value)}
              onBlur={onFieldBlurLookup}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onManualLookup();
                }
              }}
              className="w-full h-10 pl-3 pr-10 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-zinc-500 font-mono"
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

        {/* Departure Date */}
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
              onChange={e => onDepartureDateChange(e.target.value)}
              className="w-full h-10 px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
            />
          </div>
        </div>
      </div>

      {/* Non-blocking Miles / Alliance / Partnership Warning */}
      {loyaltyCheck.hasWarning && loyaltyCheck.message && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-950/35 border border-amber-700/60 text-xs text-amber-200 animate-in fade-in duration-150">
          <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-semibold text-amber-100">Carrier &amp; Miles Notice: </span>
            {loyaltyCheck.message}
          </div>
        </div>
      )}

      {/* Multiple Routes Disambiguation Banner */}
      {routeAlert === 'multiple' && detectedRoutes.length > 1 && (
        <div className="p-3 rounded-lg bg-sky-950/35 border border-sky-700/60 text-xs text-sky-200 space-y-2.5 animate-in fade-in duration-150">
          <div className="flex items-start gap-2.5">
            <GitBranch className="w-4 h-4 text-sky-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold text-sky-100 block">
                Multiple Routes Found for {airline.toUpperCase()} {flightNumber.replace(/\D/g, '')}
              </span>
              <span className="text-sky-200/85">
                This flight number operates multiple legs. Select your scheduled leg below:
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            {detectedRoutes.map((candidate, idx) => (
              <button
                key={`${candidate.origin}-${candidate.destination}`}
                type="button"
                onClick={() => onSelectRouteCandidate(idx)}
                className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold bg-sky-950/60 hover:bg-sky-900/75 text-sky-200 hover:text-white border border-sky-700/80 rounded-md transition-colors cursor-pointer shadow-sm"
              >
                <span>{candidate.origin}</span>
                <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
                <span>{candidate.destination}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Auto-detected route notification banner */}
      {routeAlert === 'confirmed' && detectedRoute && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-emerald-950/35 border border-emerald-800/60 text-xs text-emerald-300 animate-in fade-in duration-150">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-semibold text-emerald-200">Route Confirmed: </span>
              Operating <span className="font-bold underline text-white">{detectedRoute.origin} → {detectedRoute.destination}</span> for {effectiveAirline || airline} {flightNumber}
              {detectedRoute.airlineName ? ` (${detectedRoute.airlineName})` : ''}.
            </div>
          </div>
          {detectedRoutes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pl-6 sm:pl-0 flex-shrink-0">
              <span className="text-[11px] text-emerald-300/80">Other legs:</span>
              {detectedRoutes.map((candidate, idx) => {
                if (
                  candidate.origin === detectedRoute.origin &&
                  candidate.destination === detectedRoute.destination
                ) {
                  return null;
                }
                return (
                  <button
                    key={`${candidate.origin}-${candidate.destination}`}
                    type="button"
                    onClick={() => onSelectRouteCandidate(idx)}
                    className="min-h-[44px] sm:min-h-[32px] px-2.5 py-1 text-xs font-mono font-semibold bg-emerald-950/60 hover:bg-emerald-900/75 text-emerald-200 hover:text-white border border-emerald-700/80 rounded transition-colors cursor-pointer"
                  >
                    {candidate.origin} → {candidate.destination}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Potential Route Mismatch notification banner */}
      {routeAlert === 'mismatch' && detectedRoute && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-lg bg-amber-950/30 border border-amber-800/50 text-xs text-amber-300 animate-in fade-in duration-150">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <span className="inline-flex items-center gap-1 font-semibold text-amber-200 mr-1">
                <span>Potential Route Mismatch</span>
                <Tooltip
                  align="left"
                  content={
                    <div className="max-w-[280px] whitespace-normal text-left leading-relaxed font-normal">
                      <strong className="text-white font-semibold block mb-0.5">Why does this happen?</strong>
                      Airlines frequently reuse flight numbers across different city pairs, change routes seasonally, or operate multi-leg flights. Public aviation schedules can also lag behind recent timetable changes. If your ticket matches your entered airports, you can safely keep them.
                    </div>
                  }
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-300/90 hover:text-amber-100 cursor-help" />
                </Tooltip>
                <span>:</span>
              </span>
              {airline} {flightNumber} schedule operates{' '}
              <span className="font-bold underline text-white">
                {detectedRoutes.length > 1
                  ? detectedRoutes.map(r => `${r.origin} → ${r.destination}`).join(' or ')
                  : `${detectedRoute.origin} → ${detectedRoute.destination}`}
              </span>
              , but you have{' '}
              <span className="font-bold text-slate-200">{currentOrigin || '___'} → {currentDestination || '___'}</span>.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center flex-shrink-0">
            {(detectedRoutes.length > 1 ? detectedRoutes : [detectedRoute]).map((candidate, idx) => (
              <button
                key={`${candidate.origin}-${candidate.destination}`}
                type="button"
                onClick={() => onAdoptRoute(idx)}
                className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-amber-950/60 hover:bg-amber-900/75 text-amber-200 hover:text-white border border-amber-700/80 rounded-md transition-colors cursor-pointer"
              >
                Use {candidate.origin} → {candidate.destination}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Checkbox to specify route details manually */}
      <div className="pt-2 border-t border-gunmetal-border/70">
        <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showRouteDetails}
            onChange={e => onShowRouteDetailsChange(e.target.checked)}
            className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
          />
          <span className="font-medium">
            Specify route details manually (origin &amp; destination airport)
          </span>
        </label>
      </div>
      </>
      )}

      {/* Collapsible Scheduled Flight Times (Shared by Nonstop & Layover) */}
      <div className="pt-3 border-t border-gunmetal-border/70">
        <button
          type="button"
          onClick={() => setIsTimesExpanded(prev => !prev)}
          aria-expanded={isTimesExpanded}
          className="w-full min-h-[44px] sm:min-h-0 flex items-center justify-between gap-3 text-left cursor-pointer select-none group"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 group-hover:text-white transition-colors">
              Scheduled Flight Times (Optional)
            </span>
            <span
              className={`text-[11px] px-2 py-0.5 rounded border font-mono font-medium ${
                hasSavedTimes
                  ? 'bg-sky-950/60 text-sky-300 border-sky-800/60'
                  : 'bg-gunmetal-card text-gunmetal-muted border-gunmetal-border font-sans'
              }`}
            >
              {hasSavedTimes
                ? `${departureTime || '—'}${arrivalTime ? ` → ${arrivalTime}` : ''}${
                    arrivalTime && arrivalDayOffset > 0 ? ` (+${arrivalDayOffset})` : ''
                  }`
                : 'Auto-synced on live checks'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 group-hover:text-sky-300 flex-shrink-0">
            <span>{isTimesExpanded ? 'Hide' : 'Set Times'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${isTimesExpanded ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {isTimesExpanded && (
          <div className="pt-3 mt-3 border-t border-gunmetal-border/60 grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end animate-in fade-in duration-150">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {isMultiLeg ? 'First Leg Departure' : 'Departure Time'}
              </label>
              <input
                type="time"
                value={departureTime}
                onChange={e => onDepartureTimeChange(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark] font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {isMultiLeg ? 'Final Arrival' : 'Arrival Time'}
              </label>
              <input
                type="time"
                value={arrivalTime}
                onChange={e => {
                  const nextArr = e.target.value;
                  onArrivalTimeChange(nextArr);
                  if (!nextArr) {
                    onArrivalDayOffsetChange(0);
                  }
                }}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark] font-mono"
              />
            </div>

            <div className="min-h-[44px] sm:min-h-[38px] flex items-center">
              <label
                className={`flex items-center gap-2.5 text-xs font-medium select-none ${
                  arrivalTime ? 'text-slate-300 cursor-pointer' : 'text-gunmetal-muted opacity-55 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!arrivalTime}
                  checked={Boolean(arrivalTime && arrivalDayOffset > 0)}
                  onChange={e => onArrivalDayOffsetChange(e.target.checked ? 1 : 0)}
                  className="w-4 h-4 accent-slate-500 rounded cursor-pointer disabled:cursor-not-allowed"
                />
                <span>Arrives next day (+1)</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}