'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronRight, Clock, Copy, Loader2, Play } from 'lucide-react';
import GoogleIcon from '@/components/common/GoogleIcon';
import KayakIcon from '@/components/common/KayakIcon';
import { OfsAssertionStatus, OfsScrapeDiagnosticResponse, OfsSuiteMode, OfsTestCaseInput } from '@/services/providers/ofsTester';
import { getAirlineTheme } from '@/utils/airline';
import { formatDegradedFiltersSummary } from '@/utils/degradedFilters';
import { buildGoogleFlightsUrl } from '@/utils/googleFlightsUrl';
import { buildKayakFlightsUrl } from '@/utils/kayakUrl';
import { formatScraperEngineLabel } from '@/utils/scraperEngine';

export type OfsCaseRunState = 'idle' | 'queued' | 'running' | 'done' | 'aborted';

interface OfsCaseRowCardProps {
  index: number;
  testCase: OfsTestCaseInput;
  selected: boolean;
  runState: OfsCaseRunState;
  result?: OfsScrapeDiagnosticResponse;
  fallbackCurrency: string;
  busy: boolean;
  onToggleSelect: (id: string) => void;
  onRunSingle: (testCase: OfsTestCaseInput) => void;
}

const TIER_BADGES: Record<OfsSuiteMode, string> = {
  smoke: 'bg-sky-950/70 text-sky-300 border-sky-800/70',
  standard: 'bg-indigo-950/70 text-indigo-300 border-indigo-800/70',
  extended: 'bg-purple-950/70 text-purple-300 border-purple-800/70',
  full: 'bg-amber-950/60 text-amber-300 border-amber-800/60',
};

const ASSERTION_STYLES: Record<
  OfsAssertionStatus,
  { badge: string; label: string; icon: React.ReactNode }
> = {
  pass: {
    badge: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70',
    label: 'PASS',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />,
  },
  warn: {
    badge: 'bg-amber-950/60 text-amber-300 border-amber-700/70',
    label: 'WARN',
    icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />,
  },
  fail: {
    badge: 'bg-rose-950/60 text-rose-300 border-rose-700/70',
    label: 'FAIL',
    icon: <AlertCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />,
  },
};

function formatMoney(amount: number | null, currency: string): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export default function OfsCaseRowCard({
  index,
  testCase,
  selected,
  runState,
  result,
  fallbackCurrency,
  busy,
  onToggleSelect,
  onRunSingle,
}: OfsCaseRowCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'assertions' | 'itineraries' | 'raw'>('assertions');
  const [copied, setCopied] = useState(false);

  const activeCurrency = (result?.currency || testCase.currency || fallbackCurrency || 'USD').toUpperCase();

  const googleUrl = useMemo(
    () =>
      buildGoogleFlightsUrl(
        {
          tripType: testCase.tripType,
          origin: testCase.origin,
          destination: testCase.destination,
          departureDate: testCase.departureDate,
          returnDate: testCase.returnDate || undefined,
          cabinClass: testCase.cabinClass,
          fareTier: testCase.fareTier,
          passengers: testCase.passengers,
          currency: activeCurrency,
        },
        { fallbackCurrency }
      ),
    [testCase, activeCurrency, fallbackCurrency]
  );

  const kayakUrl = useMemo(
    () =>
      buildKayakFlightsUrl(
        {
          tripType: testCase.tripType,
          origin: testCase.origin,
          destination: testCase.destination,
          departureDate: testCase.departureDate,
          returnDate: testCase.returnDate || undefined,
          cabinClass: testCase.cabinClass,
          passengers: testCase.passengers,
          carryOnBags: testCase.carryOnBags,
          checkedBags: testCase.checkedBags,
          maxStops: testCase.maxStops ?? undefined,
          currency: activeCurrency,
        },
        { fallbackCurrency }
      ),
    [testCase, activeCurrency, fallbackCurrency]
  );

  const formattedRaw = useMemo(() => {
    if (!result || result.rawPayload === null || result.rawPayload === undefined) return null;
    try {
      return JSON.stringify(result.rawPayload, null, 2);
    } catch {
      return String(result.rawPayload);
    }
  }, [result]);

  const handleCopyRaw = async () => {
    if (!formattedRaw || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(formattedRaw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in non-HTTPS local environments
    }
  };

  const overallStyle = result ? ASSERTION_STYLES[result.overallStatus] : null;
  const engineLabel = result ? formatScraperEngineLabel(result.scraperEngine) : '';

  return (
    <div
      className={`rounded-xl border transition-all ${
        runState === 'running'
          ? 'bg-gunmetal-card border-sky-500/80 shadow-md'
          : selected
          ? 'bg-gunmetal-card border-gunmetal-border'
          : 'bg-gunmetal-card/60 border-gunmetal-border/60 opacity-80'
      }`}
    >
      {/* Top Row */}
      <div className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <label className="pt-0.5 flex items-center cursor-pointer">
            <input
              type="checkbox"
              disabled={busy}
              checked={selected}
              onChange={() => onToggleSelect(testCase.id)}
              aria-label={`Select test case ${testCase.title}`}
              className="w-4 h-4 rounded border-gunmetal-border bg-gunmetal-canvas text-sky-500 focus:ring-sky-500"
            />
          </label>

          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-mono text-gunmetal-muted">#{index + 1}</span>
              <span className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${TIER_BADGES[testCase.tier]}`}>
                {testCase.tier}
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border text-slate-300">
                {testCase.category}
              </span>
              {testCase.providerOverride && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-sky-950/60 border border-sky-800/60 text-sky-300">
                  Pin: {testCase.providerOverride}
                </span>
              )}
            </div>

            <h3 className="text-sm font-bold text-slate-100 leading-snug">{testCase.title}</h3>
            <p className="text-xs text-gunmetal-muted leading-relaxed">{testCase.description}</p>

            {/* Parameter Summary Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-mono text-slate-300">
              <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                {testCase.origin} {testCase.tripType === 'round_trip' ? '⇄' : '→'} {testCase.destination}
              </span>
              <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                {testCase.departureDate}
                {testCase.returnDate ? ` → ${testCase.returnDate}` : ''}
                {testCase.departureFlexDays && testCase.departureFlexDays > 0
                  ? ` (${testCase.departureFlexDirection === 'after' ? '+' : testCase.departureFlexDirection === 'before' ? '-' : '±'}${testCase.departureFlexDays}d)`
                  : ''}
              </span>
              <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                {testCase.cabinClass} · {testCase.fareTier}
              </span>
              {(testCase.passengers > 1 || testCase.carryOnBags > 0 || testCase.checkedBags > 0) && (
                <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                  {testCase.passengers} pax · {testCase.carryOnBags} CO · {testCase.checkedBags} chk
                </span>
              )}
              {testCase.searchMode === 'FlightNumber' && (
                <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                  {testCase.legs && testCase.legs.length >= 2
                    ? `Legs: ${testCase.legs.map((l) => `${l.airline}${l.flightNumber}`).join('→')}`
                    : `Flight: ${testCase.airline} ${testCase.flightNumber}`}
                  {testCase.monitorRouteAlternatives ? ' (+Alts)' : ''}
                </span>
              )}
              {testCase.includedAirlines && (
                <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                  Inc: {testCase.includedAirlines}
                </span>
              )}
              {testCase.excludedAirlines && (
                <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                  Exc: {testCase.excludedAirlines}
                </span>
              )}
              {testCase.maxStops !== undefined && testCase.maxStops !== null && (
                <span className="px-2 py-0.5 rounded bg-gunmetal-canvas border border-gunmetal-border">
                  ≤{testCase.maxStops} stop
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Telemetry & Actions */}
        <div className="flex flex-wrap items-center gap-2 lg:justify-end flex-shrink-0">
          {runState === 'queued' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-mono bg-gunmetal-canvas border-gunmetal-border text-gunmetal-muted">
              <Clock className="w-3.5 h-3.5" />
              <span>Queued</span>
            </span>
          )}
          {runState === 'running' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-mono bg-sky-950/70 border-sky-700 text-sky-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Scraping...</span>
            </span>
          )}
          {runState === 'aborted' && !result && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-mono bg-gunmetal-canvas border-gunmetal-border text-gunmetal-muted">
              <span>Stopped</span>
            </span>
          )}

          {result && overallStyle && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-bold ${overallStyle.badge}`}>
                {overallStyle.icon}
                <span>{overallStyle.label}</span>
              </span>
              {result.lowestPrice !== null && (
                <span className="px-2.5 py-1 rounded bg-gunmetal-canvas border border-gunmetal-border text-emerald-300 font-bold">
                  {formatMoney(result.lowestPrice, activeCurrency)}
                  {testCase.passengers > 1 && result.totalGroupPrice
                    ? ` (${formatMoney(result.totalGroupPrice, activeCurrency)} grp)`
                    : ''}
                </span>
              )}
              {engineLabel && (
                <span className="px-2 py-1 rounded bg-gunmetal-canvas border border-gunmetal-border text-slate-200">
                  {engineLabel}
                  {result.failbackUsed ? ' (Failback)' : ''}
                </span>
              )}
              <span className="px-2 py-1 rounded bg-gunmetal-canvas border border-gunmetal-border text-gunmetal-muted">
                {(result.durationMs / 1000).toFixed(1)}s
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onRunSingle(testCase)}
            title="Run only this test case"
            className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-sky-400" />
            <span>Run</span>
          </button>

          <a
            href={googleUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Verify on Google Flights"
            className="min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-[#4285F4]/15 border border-gunmetal-border text-slate-300 hover:text-[#4285F4] transition-colors"
          >
            <GoogleIcon className="w-3.5 h-3.5" />
          </a>

          <a
            href={kayakUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Verify on KAYAK"
            className="min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-[#FF690F]/15 border border-gunmetal-border text-slate-300 hover:text-[#FF690F] transition-colors"
          >
            <KayakIcon className="w-3.5 h-3.5" />
          </a>

          {result && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 cursor-pointer"
            >
              {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              <span>Details</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Diagnostic Drawer */}
      {result && expanded && (
        <div className="border-t border-gunmetal-border px-3.5 sm:px-4 py-3.5 bg-gunmetal-canvas/50 space-y-3 rounded-b-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['assertions', 'itineraries', 'raw'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === tab
                      ? 'bg-gunmetal-card border border-slate-500 text-slate-100'
                      : 'bg-gunmetal-canvas border border-gunmetal-border text-gunmetal-muted hover:text-slate-200'
                  }`}
                >
                  {tab === 'assertions' && `Assertions (${result.assertions.length})`}
                  {tab === 'itineraries' && `Itineraries (${result.matchedItineraryCount}/${result.rawItineraryCount})`}
                  {tab === 'raw' && 'Redacted Raw JSON'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-gunmetal-muted">
              <span>Status: <strong className="text-slate-200">{result.adapterStatus}</strong></span>
              {result.navigationsRun !== null && <span>Navs: <strong className="text-slate-200">{result.navigationsRun}</strong></span>}
              {result.jitterMs !== null && <span>Jitter: <strong className="text-slate-200">{result.jitterMs}ms</strong></span>}
              {result.standardFareEstimated && (
                <span className="px-2 py-0.5 rounded bg-sky-950/60 border border-sky-800/60 text-sky-300">
                  +1 Bag Standard Proxy
                </span>
              )}
              {result.degradedFilters.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800/60 text-amber-300">
                  {formatDegradedFiltersSummary(result.degradedFilters)}
                </span>
              )}
            </div>
          </div>

          {activeTab === 'assertions' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {result.assertions.map((item) => {
                const st = ASSERTION_STYLES[item.status];
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-gunmetal-card border border-gunmetal-border flex items-start gap-2 text-xs"
                  >
                    {st.icon}
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-200">{item.label}</div>
                      <div className="text-gunmetal-muted break-words mt-0.5">{item.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'itineraries' && (
            <div className="overflow-x-auto rounded-lg border border-gunmetal-border bg-gunmetal-card">
              {result.itineraries.length === 0 ? (
                <div className="p-4 text-xs text-gunmetal-muted">
                  No matched itineraries returned ({result.errorMessage || result.adapterStatus}).
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-gunmetal-canvas border-b border-gunmetal-border text-[11px] uppercase tracking-wider text-gunmetal-muted">
                    <tr>
                      <th className="px-3 py-2">Carrier / Flight</th>
                      <th className="px-3 py-2">Route &amp; Schedule</th>
                      <th className="px-3 py-2">Stops</th>
                      <th className="px-3 py-2">Engine &amp; Seller</th>
                      <th className="px-3 py-2 text-right">Fare</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gunmetal-border/60 font-mono">
                    {result.itineraries.slice(0, 12).map((it, idx) => {
                      const theme = getAirlineTheme(it.airline);
                      return (
                        <tr key={`${it.airline}-${it.flightNumber}-${idx}`} className="hover:bg-gunmetal-canvas/40">
                          <td className="px-3 py-2 text-slate-100">
                            <div className="font-bold">
                              {theme.shortName || it.airline} ({it.airline} {it.flightNumber || '—'})
                            </div>
                            {it.codeshares && it.codeshares.length > 0 && (
                              <div className="text-[11px] text-gunmetal-muted">
                                Codeshares: {it.codeshares.slice(0, 4).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            <div>
                              {it.origin || testCase.origin} → {it.destination || testCase.destination} · {it.departureTime || '—'} → {it.arrivalTime || '—'}
                            </div>
                            {it.returnAirline && (
                              <div className="text-[11px] text-sky-300 mt-0.5">
                                Return: {it.returnAirline} {it.returnFlightNumber || ''} ({it.returnOrigin} → {it.returnDestination}) · {it.returnDepartureTime} → {it.returnArrivalTime}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            {it.stops === 0
                              ? 'Nonstop'
                              : `${it.stops} stop${it.stops === 1 ? '' : 's'}${
                                  it.layoverAirports && it.layoverAirports.length > 0
                                    ? ` (${it.layoverAirports.join(', ')})`
                                    : ''
                                }`}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            <div>{it.provider || '—'}</div>
                            {(it.bookingProvider || it.bookingProviderTier) && (
                              <div className="text-[11px] text-gunmetal-muted">
                                {it.bookingProvider || it.bookingProviderTier}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-emerald-300">
                            <div>{formatMoney(it.price, activeCurrency)}</div>
                            {it.totalPrice && testCase.passengers > 1 && (
                              <div className="text-[11px] text-gunmetal-muted font-normal">
                                {formatMoney(it.totalPrice, activeCurrency)} total
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'raw' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-emerald-300/90">
                  Secrets Redacted · Raw ScrapeResponse Payload
                </span>
                {formattedRaw && (
                  <button
                    type="button"
                    onClick={handleCopyRaw}
                    className="min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-gunmetal-card border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <pre className="p-3 rounded-lg bg-gunmetal-card border border-gunmetal-border text-[11px] font-mono text-slate-200 overflow-x-auto max-h-96">
                {formattedRaw || 'No raw JSON payload captured.'}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}