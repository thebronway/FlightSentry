'use client';

import { useState } from 'react';
import { AlertTriangle, CalendarRange } from 'lucide-react';
import { DepartureFlexDays, DepartureFlexDirection } from '@/types';
import { getCoLocationInfo } from '@/utils/coLocations';
import { expandFlexDateWindow, formatFlexOptionValue, formatShortFlexDate, parseFlexOptionValue } from '@/utils/flexDates';
import SettingsSelect from '../settings/shared/SettingsSelect';
import { expandAlliancesToAirlines, resolveAllianceKey } from '@/utils/airlineThemes';
import { resolveLoyaltyProgram } from '@/utils/loyaltyPrograms';
import { normalizeAirlineCode, isValidAirlineCode } from '@/utils/airline';
import ReturnAirportFields from '../common/ReturnAirportFields';
import AirlineTagInput from '../common/AirlineTagInput';
import { TrackingOption } from './useFlightModalState';

interface Props {
  trackingType: TrackingOption;
  tripType?: 'one_way' | 'round_trip';
  showRouteDetails: boolean;
  hasConnectingLegs?: boolean;
  monitorRouteAlternatives?: boolean;
  origin: string;
  destination: string;
  departureDate: string;
  departureFlexDays?: DepartureFlexDays;
  departureFlexDirection?: DepartureFlexDirection;
  returnDate?: string;
  returnOrigin?: string;
  returnDestination?: string;
  minDepartureDate: string;
  includedAirlines: string;
  excludedAirlines: string;
  isPoints?: boolean;
  currency?: string;
  onOriginChange: (val: string) => void;
  onDestinationChange: (val: string) => void;
  onDepartureDateChange: (val: string) => void;
  onDepartureFlexChange?: (days: DepartureFlexDays, direction: DepartureFlexDirection) => void;
  onReturnDateChange?: (val: string) => void;
  onReturnAirportsChange?: (updates: { returnOrigin?: string; returnDestination?: string }) => void;
  onIncludedAirlinesChange: (val: string) => void;
  onExcludedAirlinesChange: (val: string) => void;
}

export default function RouteSection({
  trackingType,
  tripType = 'one_way',
  showRouteDetails,
  hasConnectingLegs = false,
  monitorRouteAlternatives = false,
  origin,
  destination,
  departureDate,
  departureFlexDays = 0,
  departureFlexDirection = 'both',
  returnDate = '',
  returnOrigin = '',
  returnDestination = '',
  minDepartureDate,
  includedAirlines,
  excludedAirlines,
  isPoints = false,
  currency,
  onOriginChange,
  onDestinationChange,
  onDepartureDateChange,
  onDepartureFlexChange,
  onReturnDateChange,
  onReturnAirportsChange,
  onIncludedAirlinesChange,
  onExcludedAirlinesChange,
}: Props) {
  const isRouteWatch = trackingType === 'route_watch';
  const allowMultiAirport = isRouteWatch || monitorRouteAlternatives;

  if ((!isRouteWatch && !showRouteDetails) || hasConnectingLegs) {
    return null;
  }

  const [draftIncluded, setDraftIncluded] = useState('');
  const originInfo = isRouteWatch ? getCoLocationInfo(origin) : null;
  const destInfo = isRouteWatch ? getCoLocationInfo(destination) : null;

  const loyaltyProgram = isRouteWatch && isPoints ? resolveLoyaltyProgram(currency) : null;
  const routeLoyaltyWarning = (() => {
    if (!loyaltyProgram) return null;
    const draftToken = draftIncluded.trim();
    const resolvedDraft = draftToken
      ? resolveAllianceKey(draftToken) || (() => {
          const norm = normalizeAirlineCode(draftToken);
          return norm !== 'UN' && isValidAirlineCode(norm) ? norm : (isValidAirlineCode(draftToken.toUpperCase()) ? draftToken.toUpperCase() : '');
        })()
      : '';
    const combinedInclusions = [includedAirlines, resolvedDraft].filter(Boolean).join(', ');
    const expandedSelected = expandAlliancesToAirlines(combinedInclusions);
    const recommendedTag = loyaltyProgram.alliance || loyaltyProgram.hostCarriers[0];
    const networkLabel = loyaltyProgram.allianceName
      ? `${loyaltyProgram.allianceName} alliance or partner airline`
      : `${loyaltyProgram.hostCarriers.join('/')} or partner airline`;

    if (expandedSelected.length === 0) {
      return {
        message: `${currency} (${loyaltyProgram.programLabel}) typically applies to ${networkLabel} flights. Consider adding ${recommendedTag} under Airline Inclusions (optional).`,
        recommendedTag,
      };
    }

    const hasIncompatible = expandedSelected.some(code => !loyaltyProgram.allowedCarriers.includes(code));
    if (hasIncompatible) {
      return {
        message: `One or more selected airlines may not be bookable with ${currency} (${loyaltyProgram.programLabel}), which generally requires a ${networkLabel}.`,
        recommendedTag,
      };
    }

    return null;
  })();

  const handleAirportInput = (raw: string, setter: (val: string) => void) => {
    if (allowMultiAirport) {
      setter(raw.toUpperCase());
    } else {
      setter(raw.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase());
    }
  };

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Route & Airports
        </label>
        <span className="text-[11px] text-gunmetal-muted">
          {allowMultiAirport
            ? 'Origin and destination airport or co-location codes'
            : 'Single 3-letter IATA airport codes (use Route Alternatives below for co-location clusters)'}
        </span>
      </div>

      <div
        className={`grid ${
          isRouteWatch
            ? tripType === 'round_trip'
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-1 sm:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2'
        } gap-3`}
      >
        {/* Departure Date for Route Watch */}
        {isRouteWatch && (
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              {tripType === 'round_trip' ? 'Outbound Date *' : 'Departure Date *'}
            </label>
            <input
              required
              type="date"
              min={minDepartureDate}
              value={departureDate}
              onChange={e => onDepartureDateChange(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
            />
          </div>
        )}

        {/* Return Date for Round-Trip Route Watch */}
        {isRouteWatch && tripType === 'round_trip' && (
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Return Date *
            </label>
            <input
              required
              type="date"
              min={departureDate || minDepartureDate}
              value={returnDate}
              onChange={e => onReturnDateChange?.(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
            />
          </div>
        )}

        {/* Origin */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Origin Airport (IATA) *
          </label>
          <input
            required
            maxLength={allowMultiAirport ? 30 : 3}
            pattern={allowMultiAirport ? undefined : "[A-Za-z]{3}"}
            placeholder={allowMultiAirport ? "e.g. DCA, WAS, or DFW, DAL" : "e.g. DCA"}
            value={origin}
            onChange={e => handleAirportInput(e.target.value, onOriginChange)}
            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
          />
          {originInfo && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1 text-[11px]">
              <span className="text-gunmetal-muted font-sans">{originInfo.description}</span>
              {originInfo.suggestedCode && originInfo.suggestedActionLabel && (
                <button
                  type="button"
                  onClick={() => onOriginChange(originInfo.suggestedCode!)}
                  className="text-sky-400 hover:text-sky-300 font-semibold underline transition-colors"
                >
                  {originInfo.suggestedActionLabel} &rarr;
                </button>
              )}
            </div>
          )}
        </div>

        {/* Destination */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Destination Airport (IATA) *
          </label>
          <input
            required
            maxLength={allowMultiAirport ? 30 : 3}
            pattern={allowMultiAirport ? undefined : "[A-Za-z]{3}"}
            placeholder={allowMultiAirport ? "e.g. LAX, NYC, or MIA, FLL" : "e.g. LAX"}
            value={destination}
            onChange={e => handleAirportInput(e.target.value, onDestinationChange)}
            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
          />
          {destInfo && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1 text-[11px]">
              <span className="text-gunmetal-muted font-sans">{destInfo.description}</span>
              {destInfo.suggestedCode && destInfo.suggestedActionLabel && (
                <button
                  type="button"
                  onClick={() => onDestinationChange(destInfo.suggestedCode!)}
                  className="text-sky-400 hover:text-sky-300 font-semibold underline transition-colors"
                >
                  {destInfo.suggestedActionLabel} &rarr;
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {isRouteWatch && tripType === 'round_trip' && onReturnAirportsChange && (
        <div className="pt-3 border-t border-gunmetal-border/70">
          <ReturnAirportFields
            idPrefix="route"
            origin={origin}
            destination={destination}
            returnOrigin={returnOrigin}
            returnDestination={returnDestination}
            onChange={onReturnAirportsChange}
          />
        </div>
      )}

      {/* One-Way Departure Date Flexibility (± / + / - 1 to 3 Days) */}
      {isRouteWatch && tripType === 'one_way' && onDepartureFlexChange && (() => {
        const hasAnchorDate = Boolean(departureDate && departureDate.trim());
        const calculatedDates =
          hasAnchorDate && departureFlexDays > 0
            ? expandFlexDateWindow(departureDate, departureFlexDays, {
                minDate: minDepartureDate,
                direction: departureFlexDirection,
              })
            : [];

        return (
          <div className="pt-3 border-t border-gunmetal-border/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="w-full sm:w-56 flex-shrink-0">
                <label
                  htmlFor="departure-flex-days"
                  className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 flex items-center gap-1.5 ${
                    hasAnchorDate ? 'text-slate-300' : 'text-gunmetal-muted'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5 text-sky-400" />
                  <span>Departure Date Flexibility</span>
                </label>
                <SettingsSelect
                  id="departure-flex-days"
                  compactDesktop
                  disabled={!hasAnchorDate}
                  value={formatFlexOptionValue(departureFlexDays, departureFlexDirection)}
                  onChange={(e) => {
                    const parsed = parseFlexOptionValue(e.target.value);
                    onDepartureFlexChange(parsed.days, parsed.direction);
                  }}
                >
                  <option value="0">Exact Date</option>
                  <option value="both:1">±1 Day</option>
                  <option value="after:1">+1 Day</option>
                  <option value="before:1">-1 Day</option>
                  <option value="both:2">±2 Days</option>
                  <option value="after:2">+2 Days</option>
                  <option value="before:2">-2 Days</option>
                  <option value="both:3">±3 Days</option>
                  <option value="after:3">+3 Days</option>
                  <option value="before:3">-3 Days</option>
                </SettingsSelect>
              </div>

              {(!hasAnchorDate || departureFlexDays === 0) && (
                <p className="text-[11px] text-gunmetal-muted leading-relaxed sm:pb-2">
                  {!hasAnchorDate
                    ? 'Select a departure date above to enable flexible multi-date tracking.'
                    : 'Compare nearby departure dates on a single watch instead of creating separate route cards.'}
                </p>
              )}
            </div>

            {calculatedDates.length > 0 && (
              <div className="p-3.5 rounded-lg bg-sky-950/25 border border-sky-800/50 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200 mr-1">
                    Searching {calculatedDates.length} {calculatedDates.length === 1 ? 'Date' : 'Dates'}:
                  </span>
                  {calculatedDates.map((d) => {
                    const isAnchor = d === departureDate;
                    return (
                      <span
                        key={d}
                        className={`px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${
                          isAnchor
                            ? 'bg-sky-950/80 border-sky-500/70 text-sky-100'
                            : 'bg-gunmetal-card border-gunmetal-border text-slate-200'
                        }`}
                      >
                        {formatShortFlexDate(d, { includeWeekday: true })}
                      </span>
                    );
                  })}
                </div>

                <div className="space-y-1 text-[11px] text-slate-300 leading-relaxed">
                  <p>
                    <strong className="text-slate-100">OpenFareScraper:</strong> Sweeps all {calculatedDates.length} dates in a single request. Expect slightly longer search times due to ~3–6s of anti-bot pacing between dates on Google Flights.
                  </p>
                  <p>
                    <strong className="text-slate-100">Backups:</strong> Check only your main date (1 credit) by default, or use {calculatedDates.length} credits per check if &ldquo;Check Every Flexible Date on Backups&rdquo; is on in Settings.
                  </p>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Non-blocking Miles / Alliance Warning for Route Watch */}
      {routeLoyaltyWarning && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-amber-950/35 border border-amber-700/60 text-xs text-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-semibold text-amber-100">Carrier &amp; Miles Notice: </span>
              {routeLoyaltyWarning.message}
            </div>
          </div>
          {routeLoyaltyWarning.recommendedTag && !includedAirlines.split(',').map(s => s.trim().toUpperCase()).includes(routeLoyaltyWarning.recommendedTag) && (
            <button
              type="button"
              onClick={() => {
                const existing = includedAirlines.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
                onIncludedAirlinesChange([...existing, routeLoyaltyWarning.recommendedTag!].join(', '));
              }}
              className="self-end sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-amber-950/60 hover:bg-amber-900/75 text-amber-200 hover:text-white border border-amber-700/80 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              + Add {routeLoyaltyWarning.recommendedTag}
            </button>
          )}
        </div>
      )}

      {/* Airline Inclusions & Exclusions for Route Watching */}
      {isRouteWatch && (
        <div className="pt-2 border-t border-gunmetal-border/70 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Airline Inclusions (Optional)
            </label>
            <AirlineTagInput
              value={includedAirlines}
              onChange={onIncludedAirlinesChange}
              onDraftChange={setDraftIncluded}
              placeholder="e.g. DL, AA (type & press space or comma)"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Airline Exclusions (Optional)
            </label>
            <AirlineTagInput
              value={excludedAirlines}
              onChange={onExcludedAirlinesChange}
              placeholder="e.g. NK, F9 (type & press space or comma)"
            />
          </div>
        </div>
      )}

      </div>
  );
}