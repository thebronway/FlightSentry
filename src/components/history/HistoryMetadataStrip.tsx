'use client';

import { useMemo } from 'react';
import { Coins, ArrowRight } from 'lucide-react';
import { Flight, Settings } from '@/types';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { formatFlexDateSpan, formatShortFlexDate, normalizeDepartureFlexDays, resolveWinningFlexDate } from '@/utils/flexDates';
import { formatScheduleTime } from '@/utils/scheduleTime';
import { parseFlightLegs } from '@/utils/flightLegs';
import { resolveFlightScraperEngine } from '@/utils/scraperEngine';
import FlightCabinBadges from '../flightCardShared/FlightCabinBadges';
import FlightTravelerBadges from '../flightCardShared/FlightTravelerBadges';
import FlightTargetAlertChip from '../flightCardShared/FlightTargetAlertChip';
import DegradedFilterBadge from '../common/DegradedFilterBadge';
import ScraperEngineTag from '../common/ScraperEngineTag';

interface HistoryMetadataStripProps {
  flight: Flight;
  settings?: Settings | null;
}

export default function HistoryMetadataStrip({
  flight,
  settings,
}: HistoryMetadataStripProps) {
  const isRoundTrip = flight.tripType === 'round_trip' && Boolean(flight.returnDate);
  const timeFormat = settings?.timeFormat || '12h';
  const scraperEngine = useMemo(() => resolveFlightScraperEngine(flight), [flight]);
  const distinctLegPnrs = useMemo(() => {
    const primarySet = new Set(
      [flight.pnr, flight.operatingPnr]
        .map((p) => (p || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const seen = new Set<string>();
    const entries: string[] = [];
    for (const leg of [...parseFlightLegs(flight.legs), ...parseFlightLegs(flight.returnLegs)]) {
      const p = (leg.pnr || '').trim().toUpperCase();
      if (!p || primarySet.has(p)) continue;
      const label = `${leg.airline} ${p}`;
      if (!seen.has(label)) {
        seen.add(label);
        entries.push(label);
      }
    }
    return entries;
  }, [flight.legs, flight.returnLegs, flight.pnr, flight.operatingPnr]);

  const flexDays = normalizeDepartureFlexDays(flight.departureFlexDays, {
    tripType: isRoundTrip ? 'round_trip' : 'one_way',
    searchMode: flight.searchMode,
  });
  const winningFlex = flexDays > 0 ? resolveWinningFlexDate(flight) : null;

  const depTime = formatScheduleTime(flight.departureTime, timeFormat);
  const arrTime = formatScheduleTime(flight.arrivalTime, timeFormat);
  const dayOffset =
    typeof flight.arrivalDayOffset === 'number' && flight.arrivalDayOffset > 0
      ? flight.arrivalDayOffset
      : 0;
  const retDepTime = formatScheduleTime(flight.returnDepartureTime, timeFormat);
  const retArrTime = formatScheduleTime(flight.returnArrivalTime, timeFormat);
  const retDayOffset =
    typeof flight.returnArrivalDayOffset === 'number' && flight.returnArrivalDayOffset > 0
      ? flight.returnArrivalDayOffset
      : 0;

  return (
    <div className="space-y-2 pb-2.5 border-b border-gunmetal-border/60">
      {/* Compact date/time summary below lg (lg+ displays dates inline in sticky header) */}
      <div className="lg:hidden flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-200">
        {isRoundTrip && flight.returnDate ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase text-sky-400/90">OUT</span>
              <span className="font-semibold">{flight.departureDate}</span>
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
            <span className="inline-flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase text-sky-400/90">RET</span>
              <span className="font-semibold">{flight.returnDate}</span>
              {retDepTime && (
                <span className="text-gunmetal-muted inline-flex items-center gap-1">
                  <span>· {retDepTime}</span>
                  {retArrTime && (
                    <>
                      <ArrowRight className="w-2.5 h-2.5" />
                      <span>{retArrTime}</span>
                      {retDayOffset > 0 && (
                        <span className="text-[10px] font-bold text-amber-400">+{retDayOffset}</span>
                      )}
                    </>
                  )}
                </span>
              )}
            </span>
          </>
        ) : flexDays > 0 ? (
          <>
            <span className="font-semibold">
              {formatFlexDateSpan(flight.departureDate, flexDays, {
                direction: flight.departureFlexDirection,
              })}
            </span>
            {winningFlex && (
              <span className="text-emerald-400 font-semibold">
                Best: {formatShortFlexDate(winningFlex.date, { includeWeekday: true })}
              </span>
            )}
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase text-sky-400/90">DEP</span>
            <span className="font-semibold">{flight.departureDate}</span>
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

      {/* Single Unified Inline Metadata Chip Strip (scrolls naturally with modal body) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <FlightCabinBadges flight={flight} size="xs" showRebookSavings showPnr />
        {distinctLegPnrs.length > 0 && (
          <span
            title="Per-leg operating airline confirmation codes"
            className="bg-gunmetal-canvas text-sky-300 border border-sky-800/60 px-1.5 py-0.5 rounded text-[11px] font-mono font-medium flex-shrink-0"
          >
            Leg PNRs: {distinctLegPnrs.join(' · ')}
          </span>
        )}
        {flight.currency && isPointsCurrency(flight.currency) && (
          <>
            <span className="bg-amber-950/60 text-amber-300 border border-amber-800/60 px-1.5 py-0.5 rounded text-[11px] font-semibold inline-flex items-center gap-1 flex-shrink-0">
              <Coins className="w-3 h-3 text-amber-400" /> {flight.currency}
            </span>
            {flight.taxesAmount !== null && flight.taxesAmount !== undefined && flight.taxesAmount > 0 && (
              <span className="bg-gunmetal-canvas text-slate-200 border border-gunmetal-border px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold flex-shrink-0">
                +{formatCurrency(flight.taxesAmount, flight.taxesCurrency || settings?.currency || 'USD')} taxes/fees
              </span>
            )}
          </>
        )}
        <FlightTargetAlertChip flight={flight} settings={settings} size="xs" />
        <FlightTravelerBadges flight={flight} size="xs" align="left" />
        <ScraperEngineTag engine={scraperEngine} size="xs" align="left" />
        <DegradedFilterBadge
          degradedFilters={flight.latestDegradedFilters}
          size="xs"
          align="left"
        />
      </div>

      </div>
  );
}