'use client';

import { useState } from 'react';
import { ChevronDown, Eye, EyeOff, Sparkles } from 'lucide-react';
import { Flight, IgnoredItineraryRule, PriceHistory, TimeFormat } from '@/types';
import { formatCurrency } from '@/utils/format';
import { parseItineraryMetadata } from '@/utils/flightHelpers';
import { formatTimeInTimezone } from '@/utils/date';
import { isHistoryRecordDirectlyIgnored, isItineraryIgnored } from '@/utils/ignoredItineraries';
import AirlineBadge from '../common/AirlineBadge';
import DegradedFilterBadge from '../common/DegradedFilterBadge';
import SearchWarningBadge from '../common/SearchWarningBadge';
import RoundTripSlices from '../common/RoundTripSlices';
import RoutePairPills from '../common/RoutePairPills';
import { resolveReturnRoute } from '@/utils/returnAirports';
import Tooltip from '../common/Tooltip';
import GoogleIcon from '../common/GoogleIcon';
import KayakIcon from '../common/KayakIcon';
import { getGoogleFlightsUrl } from '@/utils/airline';
import { getKayakFlightsUrl } from '@/utils/kayakUrl';
import { extractItineraryDepartureDate } from '@/utils/flexDates';
import { findRecordItinerary } from '@/utils/itinerarySlices';
import { computeCheckStopPrices } from '@/utils/routeIntelligence';
import { matchesRoundTripSelection, RoundTripSelection } from '@/utils/roundTripPairs';
import type { PickFlightHandler } from '../common/PickFlightButtons';
import HistoryCheckBadges from './HistoryCheckBadges';
import HistoryCheckItinerariesList from './HistoryCheckItinerariesList';

interface Props {
  record: PriceHistory;
  rawRecord?: PriceHistory;
  projectedRecord?: PriceHistory;
  flight: Flight;
  ignoredRules?: IgnoredItineraryRule[];
  fallbackCurrency?: string | null;
  timezone?: string | null;
  timeFormat?: TimeFormat;
  showStopComparison?: boolean;
  canWatchFlight?: boolean;
  ignoreBusy?: boolean;
  roundTripSelection?: RoundTripSelection | null;
  onIgnoreFlight?: (rule: Partial<IgnoredItineraryRule>) => void;
  onUnignoreFlight?: (rule: Partial<IgnoredItineraryRule>) => void;
  onPickFlight?: PickFlightHandler;
}

export default function HistoryCheckRow({
  record,
  rawRecord,
  projectedRecord,
  flight,
  ignoredRules = [],
  fallbackCurrency,
  timezone,
  timeFormat = '12h',
  showStopComparison = false,
  canWatchFlight = false,
  ignoreBusy = false,
  roundTripSelection = null,
  onIgnoreFlight,
  onUnignoreFlight,
  onPickFlight,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const sourceRecord = rawRecord || record;
  const rawItineraries = parseItineraryMetadata(sourceRecord.metadata);
  // `record` is already scoped to the active stops view and selected flex date
  const viewItineraries = parseItineraryMetadata(record.metadata);
  const ignoredCountInCheck =
    ignoredRules.length > 0
      ? viewItineraries.filter((it) => isItineraryIgnored(it, ignoredRules)).length
      : 0;
  const activeCountInCheck = viewItineraries.length - ignoredCountInCheck;

  const pairItineraries = viewItineraries.filter((it) => matchesRoundTripSelection(it, roundTripSelection));
  const activePairCount = pairItineraries.filter((it) => !isItineraryIgnored(it, ignoredRules)).length;

  const isSourceDirectlyIgnored =
    ignoredRules.length > 0 &&
    isHistoryRecordDirectlyIgnored(
      sourceRecord,
      ignoredRules,
      flight.origin,
      flight.destination
    );

  const isFullyIgnoredCheck =
    sourceRecord.status === 'Success' &&
    ignoredRules.length > 0 &&
    !projectedRecord &&
    (ignoredCountInCheck > 0 || isSourceDirectlyIgnored);

  const displayRecord = projectedRecord || sourceRecord;
  const originalWinnerIgnored =
    sourceRecord.status === 'Success' &&
    Boolean(projectedRecord) &&
    isSourceDirectlyIgnored &&
    (projectedRecord!.price !== sourceRecord.price ||
      projectedRecord!.airline !== sourceRecord.airline ||
      projectedRecord!.flightNumber !== sourceRecord.flightNumber);

  const checkTime = formatTimeInTimezone(sourceRecord.checkedAt, timezone, timeFormat);

  const activeBenchmark =
    flight.purchasePrice && flight.purchasePrice > 0
      ? flight.purchasePrice
      : flight.baselinePrice;
  const dropFromBenchmark = isFullyIgnoredCheck ? 0 : activeBenchmark - displayRecord.price;
  const stopBreakdown =
    showStopComparison && sourceRecord.status === 'Success' && !isFullyIgnoredCheck
      ? computeCheckStopPrices(sourceRecord, flight.maxStops, ignoredRules)
      : null;

  // Resolve route & winning date for the displayed winning check record
  let checkOrigin = flight.origin || '';
  let checkDestination = flight.destination || '';
  let checkDepartureDate = flight.departureDate;
  const returnRoute = resolveReturnRoute(flight);
  let checkReturnOrigin = returnRoute.origin;
  let checkReturnDestination = returnRoute.destination;
  const displayMeta = parseItineraryMetadata(displayRecord.metadata);
  const metaToInspect = displayMeta.length > 0 ? displayMeta : viewItineraries;
  const matchingIt = findRecordItinerary(displayRecord, metaToInspect, flight);
  if (matchingIt) {
    if (matchingIt.origin && matchingIt.destination) {
      checkOrigin = matchingIt.origin;
      checkDestination = matchingIt.destination;
      // Results that do not name the return airports keep the ones being searched
      checkReturnOrigin = matchingIt.returnOrigin || flight.returnOrigin || matchingIt.destination;
      checkReturnDestination = matchingIt.returnDestination || flight.returnDestination || matchingIt.origin;
    }
    const resolvedDate = extractItineraryDepartureDate(matchingIt, flight.departureDate);
    if (resolvedDate) {
      checkDepartureDate = resolvedDate;
    }
  }

  const hasCheckRoute = Boolean(checkOrigin && checkDestination);

  const paxCount = typeof flight.passengers === 'number' && flight.passengers > 1 ? flight.passengers : 1;

  const googleFlightsUrl = getGoogleFlightsUrl(
    {
      tripType: flight.tripType,
      origin: checkOrigin || flight.origin,
      destination: checkDestination || flight.destination,
      departureDate: checkDepartureDate,
      returnDate: flight.returnDate,
      returnOrigin: checkReturnOrigin,
      returnDestination: checkReturnDestination,
      cabinClass: flight.cabinClass,
      fareTier: flight.fareTier,
      currency: flight.currency,
      passengers: flight.passengers,
    },
    fallbackCurrency
  );

  const kayakFlightsUrl = getKayakFlightsUrl(
    {
      tripType: flight.tripType,
      origin: checkOrigin || flight.origin,
      destination: checkDestination || flight.destination,
      departureDate: checkDepartureDate,
      returnDate: flight.returnDate,
      returnOrigin: checkReturnOrigin,
      returnDestination: checkReturnDestination,
      cabinClass: flight.cabinClass,
      currency: flight.currency,
      passengers: flight.passengers,
      carryOnBags: flight.carryOnBags,
      checkedBags: flight.checkedBags,
      maxStops: flight.maxStops,
    },
    fallbackCurrency
  );

  const canIgnoreSingleRow =
    flight.searchMode === 'Route' &&
    sourceRecord.status === 'Success' &&
    rawItineraries.length === 0 &&
    Boolean(displayRecord.airline && displayRecord.flightNumber);

  // A specific-flight check that stored only the tracked flight has nothing to ignore or switch to
  const isTrackedFlightOnly =
    flight.searchMode === 'FlightNumber' && rawItineraries.length === 1;

  return (
    <div className={isFullyIgnoredCheck ? 'bg-gunmetal-card/50 opacity-70' : ''}>
      <div className="px-3.5 sm:px-4 py-3 sm:py-2.5 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 hover:bg-gunmetal-canvas/70 transition-colors text-xs">
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <span className="text-gunmetal-muted font-mono sm:w-20 flex-shrink-0">
            {checkTime}
          </span>
          {displayRecord.airline && (
            <AirlineBadge
              code={displayRecord.airline}
              flightNumber={displayRecord.flightNumber}
              size="xs"
            />
          )}
          {hasCheckRoute && (
            <RoutePairPills
              origin={checkOrigin}
              destination={checkDestination}
              size="xs"
              showTooltip={false}
            />
          )}
          <span
            className={`font-bold text-sm font-mono ${
              isFullyIgnoredCheck ? 'line-through text-gunmetal-muted' : 'text-slate-100'
            }`}
          >
            {formatCurrency(displayRecord.price, flight.currency)}
          </span>
          {paxCount > 1 && !isFullyIgnoredCheck && displayRecord.price > 0 && (
            <span className="text-[10px] font-mono text-gunmetal-muted">
              ({formatCurrency(displayRecord.price * paxCount, flight.currency)} total)
            </span>
          )}

          {isFullyIgnoredCheck && (
            <span className="px-2 py-0.5 rounded border text-[10px] font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60">
              Ignored
            </span>
          )}

          {originalWinnerIgnored && sourceRecord.airline && (
            <span
              title={`Original lowest fare ${sourceRecord.airline} ${sourceRecord.flightNumber || ''} (${formatCurrency(sourceRecord.price, flight.currency)}) is ignored`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-semibold bg-amber-950/40 text-amber-300/90 border-amber-800/50"
            >
              <EyeOff className="w-2.5 h-2.5 text-amber-400" />
              <span>
                {sourceRecord.airline}
                {sourceRecord.flightNumber ? ` ${sourceRecord.flightNumber}` : ''} (
                {formatCurrency(sourceRecord.price, flight.currency)}) ignored
              </span>
            </span>
          )}

          {dropFromBenchmark > 0 && (
            <span className="text-emerald-400 font-semibold text-[11px] font-mono">
              ▼ {formatCurrency(dropFromBenchmark, flight.currency)}
            </span>
          )}
          {dropFromBenchmark < 0 && (
            <span className="text-rose-400 font-semibold text-[11px] font-mono">
              ▲ {formatCurrency(Math.abs(dropFromBenchmark), flight.currency)}
            </span>
          )}
          {stopBreakdown && (stopBreakdown.nonstop !== null || stopBreakdown.withStops !== null) && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono bg-gunmetal-canvas/90 border border-gunmetal-border rounded px-1.5 py-0.5 text-slate-300">
              <span className="text-sky-300">
                Non-stop: {stopBreakdown.nonstop !== null ? formatCurrency(stopBreakdown.nonstop, flight.currency) : '—'}
              </span>
              <span className="text-gunmetal-muted">·</span>
              <span className="text-amber-300">
                With stops: {stopBreakdown.withStops !== null ? formatCurrency(stopBreakdown.withStops, flight.currency) : '—'}
              </span>
            </span>
          )}
          <RoundTripSlices
            itinerary={matchingIt}
            departureDate={flight.departureDate}
            returnDate={flight.returnDate}
            timeFormat={timeFormat}
            className="w-full"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <HistoryCheckBadges
              record={sourceRecord}
              currency={flight.currency}
              passengers={flight.passengers}
            />
            {sourceRecord.standardFareEstimated === 1 && (
              <Tooltip
                align="right"
                content="Native Basic Economy exclusion was unavailable on this check; 1 checked bag per passenger was requested as a Standard-fare proxy."
              >
                <span
                  tabIndex={0}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60 cursor-help"
                >
                  <Sparkles className="w-2.5 h-2.5 text-amber-400 flex-shrink-0" />
                  <span>Est. Standard (+1 Bag)</span>
                </span>
              </Tooltip>
            )}
            <DegradedFilterBadge
              degradedFilters={sourceRecord.degradedFilters}
              size="xs"
              align="right"
            />
            <SearchWarningBadge searchWarnings={sourceRecord.searchWarnings} size="xs" align="right" />

            {viewItineraries.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="min-h-[44px] sm:min-h-[26px] px-2.5 sm:px-2 py-1 sm:py-0.5 rounded border text-xs sm:text-[10px] font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border border-gunmetal-border text-sky-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>
                  {roundTripSelection ? `${activePairCount} of ` : ''}
                  {activeCountInCheck} {activeCountInCheck === 1 ? 'flight' : 'flights'}
                  {ignoredCountInCheck > 0 ? ` (${ignoredCountInCheck} ignored)` : ''}
                </span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
                />
              </button>
            )}

            {canIgnoreSingleRow && isFullyIgnoredCheck && onUnignoreFlight && (
              <button
                type="button"
                disabled={ignoreBusy}
                onClick={() =>
                  onUnignoreFlight({
                    airline: sourceRecord.airline!,
                    flightNumber: sourceRecord.flightNumber!,
                  })
                }
                className="min-h-[44px] sm:min-h-[26px] px-2.5 sm:px-2 py-1 sm:py-0.5 rounded border text-xs sm:text-[10px] font-semibold bg-amber-950/50 hover:bg-amber-900/70 border-amber-700/70 text-amber-200 hover:text-white inline-flex items-center gap-1 transition-colors disabled:opacity-45 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>Unignore</span>
              </button>
            )}

            {canIgnoreSingleRow && !isFullyIgnoredCheck && onIgnoreFlight && (
              <button
                type="button"
                disabled={ignoreBusy}
                onClick={() =>
                  onIgnoreFlight({
                    airline: displayRecord.airline!,
                    flightNumber: displayRecord.flightNumber!,
                  })
                }
                className="min-h-[44px] sm:min-h-[26px] px-2.5 sm:px-2 py-1 sm:py-0.5 rounded border text-xs sm:text-[10px] font-semibold bg-gunmetal-canvas hover:bg-amber-950/40 border-gunmetal-border hover:border-amber-800/60 text-gunmetal-muted hover:text-amber-200 inline-flex items-center gap-1 transition-colors disabled:opacity-45 cursor-pointer"
              >
                <EyeOff className="w-3 h-3 text-amber-400" />
                <span>Ignore</span>
              </button>
            )}
          </div>

          {(sourceRecord.status === 'Success' || sourceRecord.status === 'Booked') && (
            <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
              <a
                href={googleFlightsUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Verify this check on Google Flights"
                className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-[#4285F4]/15 border border-gunmetal-border text-slate-200 hover:text-[#4285F4] rounded-lg sm:rounded-md shadow-sm transition-colors"
              >
                <GoogleIcon className="w-3.5 h-3.5" />
                <span>Google Flights</span>
              </a>
              <a
                href={kayakFlightsUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Verify this check on KAYAK"
                className="min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1.5 text-xs font-semibold bg-gunmetal-canvas hover:bg-[#FF690F]/15 border border-gunmetal-border text-slate-200 hover:text-[#FF690F] rounded-lg sm:rounded-md shadow-sm transition-colors"
              >
                <KayakIcon className="w-3.5 h-3.5" />
                <span>KAYAK</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {expanded && viewItineraries.length > 0 && (
        <HistoryCheckItinerariesList
          itineraries={pairItineraries}
          isPairFiltered={Boolean(roundTripSelection)}
          flight={flight}
          ignoredRules={ignoredRules}
          timeFormat={timeFormat}
          canWatchFlight={canWatchFlight && !isTrackedFlightOnly}
          busy={ignoreBusy}
          onIgnoreFlight={isTrackedFlightOnly ? undefined : onIgnoreFlight}
          onUnignoreFlight={onUnignoreFlight}
          onPickFlight={onPickFlight}
        />
      )}
    </div>
  );
}