'use client';

import React, { useState } from 'react';
import { Activity, Calendar, CheckSquare, Clock, Eye, EyeOff, KeyRound, Loader2, Play, ShieldCheck, Square, StopCircle, X } from 'lucide-react';
import { OFS_SUITE_MODES, OfsSuiteMode } from '@/services/providers/ofsTester';

export interface OfsRunSummaryStats {
  completed: number;
  total: number;
  passed: number;
  warned: number;
  failed: number;
  elapsedMs: number;
}

interface OfsSuiteControlBarProps {
  activeMode: OfsSuiteMode;
  selectedCount: number;
  totalCatalogCount: number;
  anchorDate: string;
  cooldownSec: number;
  includeRawDom: boolean;
  countUsage: boolean;
  scraperConfigured: boolean;
  scraperEnabled: boolean;
  overrideUrl: string;
  overrideApiKey: string;
  isRunningSuite: boolean;
  isProbingHealth: boolean;
  summary: OfsRunSummaryStats | null;
  onSelectMode: (mode: OfsSuiteMode) => void;
  onSelectAllCases: () => void;
  onClearSelection: () => void;
  onAnchorDateChange: (nextDate: string) => void;
  onCooldownChange: (sec: number) => void;
  onToggleIncludeRawDom: (next: boolean) => void;
  onToggleCountUsage: (next: boolean) => void;
  onOverrideUrlChange: (val: string) => void;
  onOverrideApiKeyChange: (val: string) => void;
  onClearOverrides: () => void;
  onProbeHealth: () => void;
  onRunSuite: () => void;
  onStopSuite: () => void;
}

export default function OfsSuiteControlBar({
  activeMode,
  selectedCount,
  totalCatalogCount,
  anchorDate,
  cooldownSec,
  includeRawDom,
  countUsage,
  scraperConfigured,
  scraperEnabled,
  overrideUrl,
  overrideApiKey,
  isRunningSuite,
  isProbingHealth,
  summary,
  onSelectMode,
  onSelectAllCases,
  onClearSelection,
  onAnchorDateChange,
  onCooldownChange,
  onToggleIncludeRawDom,
  onToggleCountUsage,
  onOverrideUrlChange,
  onOverrideApiKeyChange,
  onClearOverrides,
  onProbeHealth,
  onRunSuite,
  onStopSuite,
}: OfsSuiteControlBarProps) {
  const [showOverrides, setShowOverrides] = useState(!scraperConfigured);
  const [revealKey, setRevealKey] = useState(false);

  const hasTempOverrides = Boolean(overrideUrl.trim() || overrideApiKey.trim());
  const busy = isRunningSuite || isProbingHealth;

  return (
    <div className="bg-gunmetal-card border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-5 shadow-sm">
      {/* Section 1: 4-Tier Query Budget Selector */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gunmetal-border/70 pb-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              1. Query-Budget Mode &amp; Test Matrix
            </h2>
            <p className="text-xs text-gunmetal-muted mt-0.5">
              Choose a preset query depth (from a 3-query post-upgrade smoke check to the full 16-query regression sweep) or toggle individual test cases below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onSelectAllCases}
              className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-gunmetal-canvas border border-gunmetal-border text-slate-300 hover:text-white hover:bg-gunmetal-border transition-colors disabled:opacity-40 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5 text-sky-400" />
              <span>All ({totalCatalogCount})</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onClearSelection}
              className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-gunmetal-canvas border border-gunmetal-border text-slate-300 hover:text-white hover:bg-gunmetal-border transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 text-slate-400" />
              <span>None</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {OFS_SUITE_MODES.map((mode) => {
            const isSelected = activeMode === mode.id && selectedCount === mode.queryCount;
            return (
              <button
                key={mode.id}
                type="button"
                disabled={busy}
                onClick={() => onSelectMode(mode.id)}
                className={`text-left rounded-lg border p-3.5 transition-all flex flex-col justify-between gap-2 cursor-pointer disabled:opacity-50 ${
                  isSelected
                    ? 'bg-sky-950/35 border-sky-500/80 shadow-sm'
                    : 'bg-gunmetal-canvas/70 border-gunmetal-border hover:border-slate-500/70'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      {mode.shortLabel}
                    </span>
                    <span
                      className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                        isSelected
                          ? 'bg-sky-950/80 text-sky-300 border-sky-700/70'
                          : 'bg-gunmetal-card text-gunmetal-muted border-gunmetal-border'
                      }`}
                    >
                      {mode.estimatedDuration}
                    </span>
                  </div>
                  <p className="text-xs text-gunmetal-muted leading-relaxed">
                    {mode.description}
                  </p>
                </div>
                <div className="text-[11px] font-mono text-slate-300 pt-1 border-t border-gunmetal-border/50 flex items-center justify-between">
                  <span>Budget: {mode.queryCount} scrapes</span>
                  {isSelected && <span className="text-sky-300 font-bold">Active Preset</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Execution Controls, Pacing & Credentials */}
      <div className="pt-2 border-t border-gunmetal-border/70 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          {/* Anchor Date */}
          <div className="lg:col-span-3">
            <label
              htmlFor="ofs-anchor-date"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Anchor Departure Date</span>
            </label>
            <input
              id="ofs-anchor-date"
              type="date"
              disabled={busy}
              value={anchorDate}
              onChange={(e) => e.target.value && onAnchorDateChange(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-md bg-gunmetal-canvas border border-gunmetal-border text-sm font-mono text-slate-100 focus:outline-none focus:border-sky-500 disabled:opacity-50"
            />
          </div>

          {/* Inter-Query Cooldown */}
          <div className="lg:col-span-3">
            <label
              htmlFor="ofs-cooldown-sec"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1"
            >
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Inter-Query Delay</span>
            </label>
            <select
              id="ofs-cooldown-sec"
              disabled={busy}
              value={cooldownSec}
              onChange={(e) => onCooldownChange(Number(e.target.value))}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-md bg-gunmetal-canvas border border-gunmetal-border text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-sky-500 disabled:opacity-50"
            >
              <option value={0}>0s (Use OFS Internal Pacing Only)</option>
              <option value={2}>2s Cooldown Between Cases</option>
              <option value={5}>5s Cooldown Between Cases</option>
              <option value={10}>10s Gentle Pacing</option>
            </select>
          </div>

          {/* Toggles */}
          <div className="lg:col-span-6 flex flex-wrap items-center gap-4 pt-1">
            <label className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={busy}
                checked={includeRawDom}
                onChange={(e) => onToggleIncludeRawDom(e.target.checked)}
                className="w-4 h-4 rounded border-gunmetal-border bg-gunmetal-canvas text-sky-500 focus:ring-sky-500"
              />
              <span>Request <code className="font-mono text-slate-200">includeRaw=true</code></span>
            </label>

            <label className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={busy || hasTempOverrides}
                checked={countUsage && !hasTempOverrides}
                onChange={(e) => onToggleCountUsage(e.target.checked)}
                className="w-4 h-4 rounded border-gunmetal-border bg-gunmetal-canvas text-sky-500 focus:ring-sky-500"
              />
              <span>Increment FlightSentry quota counter</span>
            </label>
          </div>
        </div>

        {/* Credential Status & Optional Overrides */}
        <div className="rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {hasTempOverrides ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border bg-amber-950/60 text-amber-300 border-amber-700/70 font-semibold">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Using Temporary Override Credentials</span>
                </span>
              ) : scraperConfigured ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border bg-emerald-950/60 text-emerald-300 border-emerald-800/60 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    Saved Credentials Ready ({scraperEnabled ? 'Enabled in Strategy' : 'Disabled in Strategy'})
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border bg-rose-950/60 text-rose-300 border-rose-800/60 font-semibold">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>No Saved OpenFareScraper Credentials Configured</span>
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => setShowOverrides((prev) => !prev)}
              className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded text-xs font-semibold bg-gunmetal-card border border-gunmetal-border text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
            >
              {showOverrides ? 'Hide Temporary Overrides' : 'Temporary URL / Key Override'}
            </button>
          </div>

          {showOverrides && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted mb-1">
                  Temporary Scraper Base URL
                </label>
                <input
                  type="url"
                  disabled={busy}
                  placeholder="http://openfarescraper:4001"
                  value={overrideUrl}
                  onChange={(e) => onOverrideUrlChange(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded bg-gunmetal-card border border-gunmetal-border text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted mb-1">
                  Temporary API Key (<code className="font-mono">ofs_...</code>)
                </label>
                <div className="relative flex items-center">
                  <input
                    type={revealKey ? 'text' : 'password'}
                    disabled={busy}
                    placeholder="ofs_<64_hex_chars>"
                    value={overrideApiKey}
                    onChange={(e) => onOverrideApiKeyChange(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[36px] pl-3 pr-9 py-1.5 rounded bg-gunmetal-card border border-gunmetal-border text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setRevealKey((prev) => !prev)}
                    title={revealKey ? 'Hide API key' : 'Reveal API key'}
                    className="absolute right-2 p-1 text-gunmetal-muted hover:text-slate-200 cursor-pointer"
                  >
                    {revealKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="md:col-span-2 flex items-end">
                <button
                  type="button"
                  disabled={busy || !hasTempOverrides}
                  onClick={onClearOverrides}
                  className="w-full min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-gunmetal-card border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons & Live Progress */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={onProbeHealth}
              className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
            >
              {isProbingHealth ? (
                <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />
              ) : (
                <Activity className="w-4 h-4 text-sky-400" />
              )}
              <span>Probe Health Only (0 Queries)</span>
            </button>

            {isRunningSuite ? (
              <button
                type="button"
                onClick={onStopSuite}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-700 text-xs sm:text-sm font-bold text-rose-100 transition-colors cursor-pointer"
              >
                <StopCircle className="w-4 h-4 text-rose-300" />
                <span>Stop Suite</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || selectedCount === 0}
                onClick={onRunSuite}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  Run Selected Suite ({selectedCount} {selectedCount === 1 ? 'Query' : 'Queries'})
                </span>
              </button>
            )}
          </div>

          {summary && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded bg-gunmetal-canvas border border-gunmetal-border text-slate-200">
                Progress: <strong>{summary.completed}</strong>/{summary.total}
              </span>
              <span className="px-2.5 py-1 rounded bg-emerald-950/60 border border-emerald-800/60 text-emerald-300">
                Pass: <strong>{summary.passed}</strong>
              </span>
              {summary.warned > 0 && (
                <span className="px-2.5 py-1 rounded bg-amber-950/60 border border-amber-700/70 text-amber-300">
                  Warn: <strong>{summary.warned}</strong>
                </span>
              )}
              {summary.failed > 0 && (
                <span className="px-2.5 py-1 rounded bg-rose-950/60 border border-rose-800/60 text-rose-300">
                  Fail: <strong>{summary.failed}</strong>
                </span>
              )}
              <span className="px-2.5 py-1 rounded bg-gunmetal-canvas border border-gunmetal-border text-gunmetal-muted">
                {(summary.elapsedMs / 1000).toFixed(1)}s
              </span>
            </div>
          )}
        </div>

        {summary && summary.total > 0 && (
          <div className="w-full h-2 rounded-full bg-gunmetal-canvas border border-gunmetal-border overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                summary.failed > 0
                  ? 'bg-rose-500'
                  : summary.warned > 0
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
              }`}
              style={{
                width: `${Math.min(100, Math.round((summary.completed / summary.total) * 100))}%`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}