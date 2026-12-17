'use client';

import { Award, CalendarRange, Loader2, Pin } from 'lucide-react';
import { Flight } from '@/types';
import { FlexDateMatrixRow, formatShortFlexDate } from '@/utils/flexDates';
import { formatCurrency } from '@/utils/format';
import { getGoogleFlightsUrl } from '@/utils/airline';
import { getKayakFlightsUrl } from '@/utils/kayakUrl';
import AirlineBadge from '../common/AirlineBadge';
import GoogleIcon from '../common/GoogleIcon';
import KayakIcon from '../common/KayakIcon';

interface Props {
  rows: FlexDateMatrixRow[];
  flight: Flight;
  fallbackCurrency?: string | null;
  pinningDate?: string | null;
  canPinDate?: boolean;
  onSelectDate: (date: string) => void;
  onPinDate?: (date: string) => void;
}

export default function FlexDateComparisonMatrix({
  rows,
  flight,
  fallbackCurrency,
  pinningDate = null,
  canPinDate = true,
  onSelectDate,
  onPinDate,
}: Props) {
  if (rows.length <= 1) return null;

  const effectiveCurrency = flight.currency || fallbackCurrency || 'USD';

  const formatStops = (stops: number | null) => {
    if (stops === null) return '';
    if (stops === 0) return 'Nonstop';
    return stops === 1 ? '1 Stop' : `${stops} Stops`;
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <CalendarRange className="w-3.5 h-3.5 text-sky-400" />
          <span>Date Comparison Matrix</span>
        </h3>
        <span className="text-[11px] text-gunmetal-muted">
          Click any date to inspect carriers &amp; check logs, or pin to lock tracking
        </span>
      </div>

      {/* Mobile Stacked Cards (< md) */}
      <div className="md:hidden space-y-2.5">
        {rows.map((row) => {
          const isPinning = pinningDate === row.date;
          const googleUrl = getGoogleFlightsUrl(
            { ...flight, departureDate: row.date },
            fallbackCurrency
          );
          const kayakUrl = getKayakFlightsUrl(
            { ...flight, departureDate: row.date },
            fallbackCurrency
          );

          return (
            <div
              key={row.date}
              className={`border rounded-lg p-3.5 space-y-2.5 ${
                row.isCheapest
                  ? 'bg-emerald-950/15 border-emerald-700/60 border-l-4 border-l-emerald-500'
                  : 'bg-gunmetal-card/90 border-gunmetal-border'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectDate(row.date)}
                  className="text-left min-w-0 flex items-center gap-2 cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-100">
                        {formatShortFlexDate(row.date, { includeWeekday: true })}
                      </span>
                      {row.isAnchor && (
                        <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-gunmetal-canvas text-slate-300 border-gunmetal-border">
                          Anchor
                        </span>
                      )}
                      {row.isCheapest && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border-emerald-800/60 uppercase">
                          <Award className="w-3 h-3" /> Best Date
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-gunmetal-muted block">
                      {row.date}
                    </span>
                  </div>
                </button>

                <div className="text-right font-mono flex-shrink-0">
                  <span className="font-black text-base text-slate-100 block">
                    {row.currentLowestPrice !== null
                      ? formatCurrency(row.currentLowestPrice, effectiveCurrency)
                      : '—'}
                  </span>
                  {row.deltaFromCheapest !== null && row.deltaFromCheapest > 0 && (
                    <span className="text-[11px] text-amber-300">
                      +{formatCurrency(row.deltaFromCheapest, effectiveCurrency)}
                    </span>
                  )}
                </div>
              </div>

              {row.hasData && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gunmetal-border/60 text-xs">
                  <div className="flex items-center gap-1.5">
                    {row.bestAirline && (
                      <AirlineBadge
                        code={row.bestAirline}
                        flightNumber={row.bestFlightNumber}
                        size="xs"
                        align="left"
                      />
                    )}
                    {row.bestStops !== null && (
                      <span className="text-[11px] text-gunmetal-muted">
                        {formatStops(row.bestStops)}
                      </span>
                    )}
                  </div>
                  {row.allTimeLow !== null && row.allTimeHigh !== null && (
                    <span className="font-mono text-[11px]">
                      <span className="text-emerald-400 font-semibold">
                        {formatCurrency(row.allTimeLow, effectiveCurrency)}
                      </span>
                      <span className="text-gunmetal-muted mx-1">–</span>
                      <span className="text-slate-400">
                        {formatCurrency(row.allTimeHigh, effectiveCurrency)}
                      </span>
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <a
                  href={googleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-[#4285F4]/15 border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-[#4285F4] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <GoogleIcon className="w-3.5 h-3.5" />
                  <span>Google</span>
                </a>
                <a
                  href={kayakUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-[#FF690F]/15 border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-[#FF690F] inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <KayakIcon className="w-3.5 h-3.5" />
                  <span>KAYAK</span>
                </a>
                {canPinDate && onPinDate && (
                  <button
                    type="button"
                    disabled={Boolean(pinningDate)}
                    onClick={() => onPinDate(row.date)}
                    className="flex-1 min-h-[44px] px-3 py-1.5 rounded-md bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-xs font-semibold text-emerald-200 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    {isPinning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Pin className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>{isPinning ? 'Pinning...' : 'Pin This Date'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Matrix Table (>= md) */}
      <div className="hidden md:block border border-gunmetal-border rounded-lg bg-gunmetal-card/80 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-gunmetal-border bg-gunmetal-canvas/60 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
                <th className="py-2.5 px-3.5">Departure Date</th>
                <th className="py-2.5 px-3.5">Current Lowest</th>
                <th className="py-2.5 px-3.5">Best Flight</th>
                <th className="py-2.5 px-3.5">Historical Range</th>
                <th className="py-2.5 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gunmetal-border/70">
              {rows.map((row) => {
                const isPinning = pinningDate === row.date;
                const googleUrl = getGoogleFlightsUrl(
                  { ...flight, departureDate: row.date },
                  fallbackCurrency
                );
                const kayakUrl = getKayakFlightsUrl(
                  { ...flight, departureDate: row.date },
                  fallbackCurrency
                );

                return (
                  <tr
                    key={row.date}
                    onClick={() => onSelectDate(row.date)}
                    className={`hover:bg-gunmetal-canvas/60 transition-colors cursor-pointer ${
                      row.isCheapest ? 'bg-emerald-950/15' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="font-bold text-slate-100">
                          {formatShortFlexDate(row.date, { includeWeekday: true })}
                        </span>
                        <span className="font-mono text-[11px] text-gunmetal-muted">
                          {row.date}
                        </span>
                        {row.isAnchor && (
                          <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-gunmetal-canvas text-slate-300 border-gunmetal-border">
                            Anchor
                          </span>
                        )}
                        {row.isCheapest && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border-emerald-800/60 uppercase">
                            <Award className="w-3 h-3" /> Best Date
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap font-mono">
                      {row.currentLowestPrice !== null ? (
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-black text-sm ${
                              row.isCheapest ? 'text-emerald-300' : 'text-slate-100'
                            }`}
                          >
                            {formatCurrency(row.currentLowestPrice, effectiveCurrency)}
                          </span>
                          {row.deltaFromCheapest !== null && row.deltaFromCheapest > 0 && (
                            <span className="text-[11px] text-amber-300/90">
                              +{formatCurrency(row.deltaFromCheapest, effectiveCurrency)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-gunmetal-muted">No data yet</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      {row.bestAirline ? (
                        <div className="flex items-center gap-2">
                          <AirlineBadge
                            code={row.bestAirline}
                            flightNumber={row.bestFlightNumber}
                            size="xs"
                            align="left"
                          />
                          {row.bestStops !== null && (
                            <span className="text-[11px] text-gunmetal-muted">
                              {formatStops(row.bestStops)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-gunmetal-muted">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3.5 whitespace-nowrap font-mono">
                      {row.allTimeLow !== null && row.allTimeHigh !== null ? (
                        <>
                          <span className="text-emerald-400 font-semibold">
                            {formatCurrency(row.allTimeLow, effectiveCurrency)}
                          </span>
                          <span className="text-gunmetal-muted mx-1.5">–</span>
                          <span className="text-slate-400">
                            {formatCurrency(row.allTimeHigh, effectiveCurrency)}
                          </span>
                        </>
                      ) : (
                        <span className="text-gunmetal-muted">—</span>
                      )}
                    </td>

                    <td
                      className="py-2.5 px-3.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <a
                          href={googleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Verify ${row.date} on Google Flights`}
                          aria-label={`Verify ${row.date} on Google Flights`}
                          className="min-h-[30px] px-2 py-1 rounded bg-gunmetal-canvas hover:bg-[#4285F4]/15 border border-gunmetal-border text-[11px] font-semibold text-slate-300 hover:text-[#4285F4] inline-flex items-center gap-1 transition-colors"
                        >
                          <GoogleIcon className="w-3 h-3" />
                        </a>
                        <a
                          href={kayakUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Verify ${row.date} on KAYAK`}
                          aria-label={`Verify ${row.date} on KAYAK`}
                          className="min-h-[30px] px-2 py-1 rounded bg-gunmetal-canvas hover:bg-[#FF690F]/15 border border-gunmetal-border text-[11px] font-semibold text-slate-300 hover:text-[#FF690F] inline-flex items-center gap-1 transition-colors"
                        >
                          <KayakIcon className="w-3 h-3" />
                        </a>
                        {canPinDate && onPinDate && (
                          <button
                            type="button"
                            disabled={Boolean(pinningDate)}
                            onClick={() => onPinDate(row.date)}
                            title={`Lock this watch to ${row.date} (Exact Date)`}
                            className="min-h-[30px] px-2.5 py-1 rounded bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-[11px] font-semibold text-emerald-200 hover:text-white inline-flex items-center gap-1 transition-colors disabled:opacity-45 cursor-pointer"
                          >
                            {isPinning ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Pin className="w-3 h-3 text-emerald-400" />
                            )}
                            <span>{isPinning ? 'Pinning...' : 'Pin This Date'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}