'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, EyeOff, RotateCcw } from 'lucide-react';
import { Flight, IgnoredItineraryRule, PriceHistory, RouteItinerary, TimeFormat } from '@/types';
import { formatCurrency } from '@/utils/format';
import { parseItineraryMetadata } from '@/utils/flightHelpers';
import { buildIgnoredRuleKey, isItineraryIgnored } from '@/utils/ignoredItineraries';
import { computeArrivalDayOffset, formatScheduleTime } from '@/utils/scheduleTime';
import AirlineBadge from '../common/AirlineBadge';
import RoutePairPills from '../common/RoutePairPills';

interface Props {
  rules: IgnoredItineraryRule[];
  rawHistory: PriceHistory[];
  flight: Pick<Flight, 'currency' | 'departureDate'>;
  timeFormat?: TimeFormat;
  busy?: boolean;
  onUnignore: (rule: IgnoredItineraryRule) => void;
  onClearAll: () => void;
}

interface ResolvedIgnoredDetail {
  origin: string | null;
  destination: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  arrivalOffset: number | null;
  stopsLabel: string | null;
  lastPrice: number | null;
}

export default function HistoryIgnoredFlightsBar({
  rules,
  rawHistory,
  flight,
  timeFormat = '12h',
  busy = false,
  onUnignore,
  onClearAll,
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false);

  const detailsByRuleKey = useMemo(() => {
    const map: Record<string, ResolvedIgnoredDetail> = {};
    if (rules.length === 0) return map;

    // Raw history is ordered newest -> oldest; pick the most recent observed match per rule
    for (const rule of rules) {
      const key = buildIgnoredRuleKey(rule);
      let matchedIt: RouteItinerary | null = null;

      for (const rec of rawHistory) {
        if (rec.status !== 'Success') continue;
        const itins = parseItineraryMetadata(rec.metadata);
        const found = itins.find((it) => isItineraryIgnored(it, [rule]));
        if (found) {
          matchedIt = found;
          break;
        }
      }

      const dep = formatScheduleTime(matchedIt?.departureTime, timeFormat);
      const arr = formatScheduleTime(matchedIt?.arrivalTime, timeFormat);
      const offset = computeArrivalDayOffset(
        matchedIt?.departureTime,
        matchedIt?.arrivalTime,
        flight.departureDate
      );
      const stopsLabel = matchedIt
        ? matchedIt.isNonstop || matchedIt.stops === 0
          ? 'Nonstop'
          : `${matchedIt.stops || 1} Stop${(matchedIt.stops || 1) > 1 ? 's' : ''}${
              matchedIt.layoverAirports && matchedIt.layoverAirports.length > 0
                ? ` (${matchedIt.layoverAirports.join(', ')})`
                : ''
            }`
        : null;

      map[key] = {
        origin: rule.origin || matchedIt?.origin || null,
        destination: rule.destination || matchedIt?.destination || null,
        departureTime: dep,
        arrivalTime: arr,
        arrivalOffset: offset && offset > 0 ? offset : null,
        stopsLabel,
        lastPrice:
          matchedIt && typeof matchedIt.price === 'number' && matchedIt.price > 0
            ? matchedIt.price
            : null,
      };
    }

    return map;
  }, [rules, rawHistory, timeFormat, flight.departureDate]);

  if (rules.length === 0) return null;

  return (
    <div className="border border-amber-800/50 rounded-lg bg-amber-950/20 overflow-hidden">
      <div className="px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
          className="min-h-[44px] sm:min-h-[32px] flex-1 min-w-0 flex items-center gap-2 text-left text-xs font-bold text-amber-200 hover:text-white transition-colors cursor-pointer"
        >
          <ChevronRight
            className={`w-4 h-4 text-amber-400 flex-shrink-0 transition-transform duration-150 ${
              isExpanded ? 'rotate-90' : ''
            }`}
          />
          <EyeOff className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <span>Ignored Flights ({rules.length})</span>
          <span className="text-[11px] font-normal text-amber-200/80 truncate">
            — {isExpanded ? 'Excluded from current price, alerts, charts & metrics' : 'Click to view schedule details or restore'}
          </span>
        </button>

        {isExpanded && rules.length > 1 && (
          <button
            type="button"
            disabled={busy}
            onClick={onClearAll}
            className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-gunmetal-card/90 hover:bg-gunmetal-border border border-amber-800/60 text-xs sm:text-[11px] font-semibold text-amber-200 hover:text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer flex-shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restore All</span>
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-amber-800/40 space-y-2">
          <div className="divide-y divide-gunmetal-border/60 border border-gunmetal-border rounded-lg bg-gunmetal-card/80 overflow-hidden">
            {rules.map((rule) => {
              const key = buildIgnoredRuleKey(rule);
              const detail = detailsByRuleKey[key];

              return (
                <div
                  key={key}
                  className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <AirlineBadge
                      code={rule.airline}
                      flightNumber={rule.flightNumber}
                      size="xs"
                    />

                    {detail?.origin && detail?.destination ? (
                      <RoutePairPills
                        origin={detail.origin}
                        destination={detail.destination}
                        size="xs"
                        showTooltip={false}
                      />
                    ) : detail?.origin ? (
                      <span className="text-[11px] font-mono text-slate-300">
                        from {detail.origin}
                      </span>
                    ) : null}

                    {detail?.departureTime && (
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-200 bg-gunmetal-canvas/80 border border-gunmetal-border px-2 py-0.5 rounded">
                        <span>{detail.departureTime}</span>
                        {detail.arrivalTime && (
                          <>
                            <ArrowRight className="w-2.5 h-2.5 text-gunmetal-muted flex-shrink-0" />
                            <span>{detail.arrivalTime}</span>
                            {detail.arrivalOffset && (
                              <span className="text-[10px] font-bold text-amber-400">
                                +{detail.arrivalOffset}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                    )}

                    {detail?.stopsLabel && (
                      <span className="text-[11px] text-gunmetal-muted font-mono">
                        {detail.stopsLabel}
                      </span>
                    )}

                    {detail?.lastPrice !== null && detail?.lastPrice !== undefined && (
                      <span className="text-[11px] font-mono text-gunmetal-muted">
                        Last seen: {formatCurrency(detail.lastPrice, flight.currency)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUnignore(rule)}
                    title={`Restore ${rule.airline} ${rule.flightNumber} to active tracking`}
                    className="self-end sm:self-center min-h-[44px] sm:min-h-[30px] px-3 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer flex-shrink-0"
                  >
                    <RotateCcw className="w-3 h-3 text-emerald-400" />
                    <span>Restore</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}