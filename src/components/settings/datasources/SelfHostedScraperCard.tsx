'use client';

import { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';
import { ChevronUp, ChevronDown, FileText, RefreshCw, CheckCircle2, AlertTriangle, AlertCircle, ExternalLink } from 'lucide-react';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import { formatRoutingModeLabel, getCooldownEngines, resolveScraperCircuitBreakerActive, resolveScraperUsageSummary } from '@/utils/openFareScraperHealth';
import { evaluateOpenFareScraperVersion } from '@/utils/openFareScraperVersion';
import MaskedSecretInput from '../shared/MaskedSecretInput';
import ProviderCapabilitiesFooter from './ProviderCapabilitiesFooter';

interface Props {
  providerName: string;
  rankIndex: number;
  totalCount: number;
  isEnabled: boolean;
  prioritizeFirst: boolean;
  scraperUrl: string;
  scraperApiKey: string;
  hasApiKey?: boolean;
  initialHealth?: ScraperHealthResponse | null;
  onHealthUpdated?: (health: ScraperHealthResponse | null) => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
  status?: { type: 'success' | 'error'; message: string } | null;
  onToggleEnabled: (checked: boolean) => void;
  onTogglePrioritizeFirst: (checked: boolean) => void;
  onMove: (direction: -1 | 1) => void;
  onUrlChange: (val: string) => void;
  onUrlBlur: (val: string) => void;
  onApiKeyChange: (val: string) => void;
  onApiKeyBlur: (val: string) => void;
  onApiKeyClear?: () => void;
  onOpenLogs?: () => void;
}

const STATE_DISPLAY: Record<
  ScraperHealthResponse['state'],
  { label: string; badgeClass: string }
> = {
  ready: {
    label: 'Ready',
    badgeClass: 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60',
  },
  paused: {
    label: 'Paused',
    badgeClass: 'bg-amber-950/60 text-amber-300 border-amber-700/70',
  },
  cooldown: {
    label: 'Cooldown',
    badgeClass: 'bg-amber-950/60 text-amber-300 border-amber-700/70',
  },
  rate_limited: {
    label: 'Rate Limited',
    badgeClass: 'bg-rose-950/60 text-rose-400 border-rose-800/60',
  },
};

export default function SelfHostedScraperCard({
  providerName,
  rankIndex,
  totalCount,
  isEnabled,
  prioritizeFirst,
  scraperUrl,
  scraperApiKey,
  hasApiKey = false,
  initialHealth = null,
  onHealthUpdated,
  onNotify,
  status,
  onToggleEnabled,
  onTogglePrioritizeFirst,
  onMove,
  onUrlChange,
  onUrlBlur,
  onApiKeyChange,
  onApiKeyBlur,
  onApiKeyClear,
  onOpenLogs,
}: Props) {
  const [testing, setTesting] = useState(false);
  const [refreshingTelemetry, setRefreshingTelemetry] = useState(false);
  const [healthResult, setHealthResult] = useState<ScraperHealthResponse | null>(initialHealth);

  const fetchHealthStatus = useCallback(
    async (urlToTest: string, keyToTest: string, mode: 'silent' | 'test' | 'refresh') => {
      if (!urlToTest.trim() || (!keyToTest.trim() && !hasApiKey)) {
        setHealthResult(null);
        return;
      }

      const startedAt = Date.now();
      if (mode === 'refresh') {
        setRefreshingTelemetry(true);
      } else if (mode === 'test') {
        setTesting(true);
      }

      try {
        const res = await fetch('/api/settings/test-scraper', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            openfareScraperUrl: urlToTest,
            ...(keyToTest.trim() ? { openfareScraperApiKey: keyToTest } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.health) {
          const nextHealth = data.health as ScraperHealthResponse;
          setHealthResult(nextHealth);
          onHealthUpdated?.(nextHealth);
          if (mode === 'test') {
            const stateLabel = STATE_DISPLAY[nextHealth.state]?.label || nextHealth.state;
            onNotify?.(
              `OpenFareScraper connection verified (v${nextHealth.version} · ${stateLabel})`,
              'success'
            );
          } else if (mode === 'refresh') {
            onNotify?.('OpenFareScraper telemetry refreshed', 'success');
          }
        } else {
          setHealthResult(null);
          onHealthUpdated?.(null);
          if (mode !== 'silent') {
            onNotify?.(data.error || `Connection test failed (HTTP ${res.status})`, 'error');
          }
        }
      } catch (err: any) {
        setHealthResult(null);
        onHealthUpdated?.(null);
        if (mode !== 'silent') {
          onNotify?.(err?.message || 'Network error connecting to OpenFareScraper', 'error');
        }
      } finally {
        if (mode !== 'silent') {
          const remaining = 400 - (Date.now() - startedAt);
          if (remaining > 0) {
            await new Promise(resolve => setTimeout(resolve, remaining));
          }
        }
        if (mode === 'refresh') {
          setRefreshingTelemetry(false);
        } else if (mode === 'test') {
          setTesting(false);
        }
      }
    },
    [hasApiKey, onHealthUpdated, onNotify]
  );

  // Automatically load live health & rolling quota telemetry when not preloaded
  useEffect(() => {
    if (!initialHealth && scraperUrl.trim() && (scraperApiKey.trim() || hasApiKey)) {
      void fetchHealthStatus(scraperUrl, scraperApiKey, 'silent');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`border rounded-lg transition-all ${
        isEnabled
          ? 'bg-gunmetal-canvas/60 border-gunmetal-border shadow-sm'
          : 'bg-gunmetal-canvas/30 border-gunmetal-border/50 opacity-60'
      }`}
    >
      <div className="p-3.5 sm:p-4 border-b border-gunmetal-border/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <span className="w-7 h-7 rounded-md bg-gunmetal-canvas border border-gunmetal-border flex items-center justify-center text-xs font-mono font-bold text-slate-300 flex-shrink-0">
            #{rankIndex + 1}
          </span>
          <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={e => onToggleEnabled(e.target.checked)}
              className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
            />
            <Image
              src="/OpenFareScraper-icon-sm.png"
              alt="OpenFareScraper"
              width={20}
              height={20}
              className="w-5 h-5 object-contain rounded flex-shrink-0"
            />
            <span className={`font-bold text-sm ${isEnabled ? 'text-slate-100' : 'text-gunmetal-muted'}`}>
              {providerName}
            </span>
          </label>
          <span className="text-xs font-semibold px-2 py-0.5 rounded border bg-amber-950/40 text-amber-400 border-amber-800/40">
            Self-Hosted Scraper
          </span>
          {isEnabled && prioritizeFirst && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded border bg-sky-950/40 text-sky-300 border-sky-800/40">
              Prioritized First
            </span>
          )}
          {!isEnabled && (
            <span className="text-xs uppercase font-bold text-gunmetal-muted bg-gunmetal-canvas px-2 py-0.5 rounded border border-gunmetal-border">
              Disabled
            </span>
          )}
          {status && (
            <span
              className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${
                status.type === 'success'
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60'
                  : 'bg-rose-950/60 text-rose-400 border-rose-800/60'
              }`}
            >
              {status.message}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 ml-auto sm:ml-0">
          <a
            href="https://hub.docker.com/r/thebronway/openfarescraper"
            target="_blank"
            rel="noopener noreferrer"
            title="View OpenFareScraper setup guide and Docker image on Docker Hub"
            className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1 text-xs font-semibold bg-gunmetal-canvas border border-gunmetal-border text-sky-300 hover:text-white hover:bg-gunmetal-border rounded-md shadow-sm transition-colors"
          >
            <span>Get on Docker Hub</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={() => void fetchHealthStatus(scraperUrl, scraperApiKey, 'test')}
            disabled={testing || !scraperUrl.trim() || (!scraperApiKey.trim() && !hasApiKey)}
            title="Verify OpenFareScraper URL and API key"
            className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1 text-xs font-semibold bg-gunmetal-canvas border border-gunmetal-border text-slate-300 hover:text-white hover:bg-gunmetal-border rounded-md shadow-sm transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${testing ? 'animate-spin' : ''}`} />
            <span>Test</span>
          </button>
          {onOpenLogs && (
            <button
              type="button"
              onClick={onOpenLogs}
              title={`View recent query logs for ${providerName}`}
              className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 sm:px-2.5 py-2 sm:py-1 text-xs font-semibold bg-gunmetal-canvas border border-gunmetal-border text-slate-300 hover:text-white hover:bg-gunmetal-border rounded-md shadow-sm transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>Logs</span>
            </button>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onMove(-1)}
              disabled={rankIndex === 0}
              title="Move up in priority"
              aria-label={`Move ${providerName} up in priority`}
              className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center p-2 sm:p-1.5 text-slate-300 bg-gunmetal-canvas border border-gunmetal-border hover:bg-gunmetal-border hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-colors rounded-md shadow-sm cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onMove(1)}
              disabled={rankIndex === totalCount - 1}
              title="Move down in priority"
              aria-label={`Move ${providerName} down in priority`}
              className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center p-2 sm:p-1.5 text-slate-300 bg-gunmetal-canvas border border-gunmetal-border hover:bg-gunmetal-border hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-colors rounded-md shadow-sm cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="openfarescraper-url"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1"
            >
              Scraper Base URL
            </label>
            <input
              id="openfarescraper-url"
              type="url"
              disabled={!isEnabled}
              value={scraperUrl}
              onChange={e => onUrlChange(e.target.value)}
              onBlur={e => {
                onUrlBlur(e.target.value);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="http://openfarescraper:4001"
              className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 focus:outline-none focus:border-slate-500 disabled:opacity-50 text-sm font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="openfarescraper-apikey"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1"
            >
              API Key
            </label>
            <MaskedSecretInput
              id="openfarescraper-apikey"
              type="password"
              disabled={!isEnabled}
              value={scraperApiKey}
              hasSavedValue={hasApiKey}
              placeholder="ofs_..."
              clearLabel="Clear OpenFareScraper API key"
              className="font-mono"
              onChange={onApiKeyChange}
              onCommit={onApiKeyBlur}
              onClear={() => onApiKeyClear?.()}
            />
            <span className="text-[11px] text-gunmetal-muted block mt-1">
              Deploy <span className="font-mono text-slate-300">thebronway/openfarescraper</span> and generate an <span className="font-mono text-slate-300">ofs_</span> key in its web UI.
            </span>
          </div>
        </div>

        {/* Hybrid Routing Priority Toggle */}
        <div className="pt-3 border-t border-gunmetal-border/70">
          <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={!isEnabled}
              checked={prioritizeFirst}
              onChange={e => onTogglePrioritizeFirst(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-slate-500 rounded disabled:opacity-50"
            />
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-slate-200 block">
                Always run scraper first (override priority rank to preserve API quotas)
              </span>
              <span className="text-[11px] text-gunmetal-muted block">
                When checked, OpenFareScraper is queried before metered APIs regardless of its #{rankIndex + 1} rank. When unchecked, it follows its rank and the active Query Routing Strategy alongside your API providers.
              </span>
            </div>
          </label>
        </div>

        {healthResult && (() => {
          const versionCheck = evaluateOpenFareScraperVersion(healthResult.version);
          const usageSummary = resolveScraperUsageSummary(healthResult);
          const circuitBreakerActive = resolveScraperCircuitBreakerActive(healthResult);
          const cooldownEngines = getCooldownEngines(healthResult);
          const hasAnyCooldown = circuitBreakerActive || cooldownEngines.length > 0;
          const cooldownLabel = circuitBreakerActive
            ? 'Active (Cooldown)'
            : cooldownEngines.length > 0
            ? `Partial (${cooldownEngines.map((e) => (e === 'google' ? 'Google' : 'KAYAK')).join(', ')})`
            : 'Inactive';
          const versionBadgeClass =
            versionCheck.status === 'supported'
              ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60'
              : versionCheck.status === 'outdated'
              ? 'bg-amber-950/60 text-amber-300 border-amber-700/70'
              : 'bg-rose-950/60 text-rose-400 border-rose-800/60';
          const versionSuffix =
            versionCheck.status === 'outdated'
              ? ' • Update Recommended'
              : versionCheck.status === 'unsupported'
              ? ' • Unsupported'
              : '';

          return (
          <div className="p-3.5 rounded-md bg-gunmetal-card/80 border border-gunmetal-border space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-200 flex items-center gap-1.5">
                  {healthResult.state === 'ready' && versionCheck.status === 'supported' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : versionCheck.status === 'unsupported' ? (
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                  )}
                  <span>Scraper Telemetry</span>
                </span>
                <span
                  title={
                    versionCheck.message ||
                    `Supported (minimum v${versionCheck.minVersion}, recommended v${versionCheck.recommendedVersion}+)`
                  }
                  className={`px-2 py-0.5 rounded border font-mono text-xs font-semibold ${versionBadgeClass}`}
                >
                  v{healthResult.version}{versionSuffix}
                </span>
                {healthResult.updateAvailable && healthResult.latestVersion && (
                  <span className="px-2 py-0.5 rounded border font-mono text-xs font-semibold bg-emerald-950/60 text-emerald-300 border-emerald-800/60">
                    Update Available (v{healthResult.latestVersion})
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded border text-xs font-bold ${
                    STATE_DISPLAY[healthResult.state]?.badgeClass ||
                    'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {STATE_DISPLAY[healthResult.state]?.label || healthResult.state}
                </span>
                {healthResult.routingMode && (
                  <span className="px-2 py-0.5 rounded border text-xs font-semibold bg-sky-950/60 text-sky-300 border-sky-800/60">
                    {formatRoutingModeLabel(healthResult.routingMode)}
                  </span>
                )}
                {typeof healthResult.googleFailbackToKayak === 'boolean' && (
                  <span
                    className={`px-2 py-0.5 rounded border text-xs font-semibold ${
                      healthResult.googleFailbackToKayak
                        ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50'
                        : 'bg-gunmetal-canvas text-gunmetal-muted border-gunmetal-border'
                    }`}
                  >
                    Failback: {healthResult.googleFailbackToKayak ? 'ON' : 'OFF'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-mono text-gunmetal-muted">
                  Queue Depth: <strong className="text-slate-200">{healthResult.queueDepth}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void fetchHealthStatus(scraperUrl, scraperApiKey, 'refresh')}
                  disabled={refreshingTelemetry}
                  title="Refresh live scraper telemetry"
                  className="min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 text-sky-400 ${refreshingTelemetry ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
              <div className="p-2.5 rounded bg-gunmetal-canvas/70 border border-gunmetal-border">
                <span className="block text-[11px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
                  Pause Status
                </span>
                <span className={healthResult.paused ? 'text-amber-300 font-bold' : 'text-slate-200 font-semibold'}>
                  {healthResult.paused ? 'Paused' : 'Active'}
                </span>
                {healthResult.paused && healthResult.statusReason && (
                  <span className="block text-[11px] font-sans text-amber-300/90 mt-0.5 break-words">
                    {healthResult.statusReason}
                  </span>
                )}
              </div>

              <div className="p-2.5 rounded bg-gunmetal-canvas/70 border border-gunmetal-border">
                <span className="block text-[11px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
                  Circuit Breaker
                </span>
                <span
                  className={
                    hasAnyCooldown ? 'text-amber-300 font-bold' : 'text-slate-200 font-semibold'
                  }
                >
                  {cooldownLabel}
                </span>
              </div>

              <div className="p-2.5 rounded bg-gunmetal-canvas/70 border border-gunmetal-border">
                <span className="block text-[11px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
                  Rolling Hourly Quota
                </span>
                <span className="text-slate-200 font-semibold">
                  {usageSummary ? `${usageSummary.hourlyUsed} / ${usageSummary.hourlyLimit}` : '— / —'}
                </span>
              </div>

              <div className="p-2.5 rounded bg-gunmetal-canvas/70 border border-gunmetal-border">
                <span className="block text-[11px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
                  Rolling Daily Quota
                </span>
                <span className="text-slate-200 font-semibold">
                  {usageSummary ? `${usageSummary.dailyUsed} / ${usageSummary.dailyLimit}` : '— / —'}
                </span>
              </div>
            </div>

            {healthResult.engines && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                {(['google', 'kayak'] as const).map((engineKey) => {
                  const eng = healthResult.engines?.[engineKey];
                  if (!eng) return null;
                  const pacing = healthResult.pacing?.[engineKey];
                  const label = engineKey === 'google' ? 'Google Flights' : 'KAYAK';
                  const engState = STATE_DISPLAY[eng.state] || {
                    label: eng.state,
                    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
                  };
                  return (
                    <div
                      key={engineKey}
                      className="p-2.5 rounded bg-gunmetal-canvas/70 border border-gunmetal-border space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-200">{label}</span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${engState.badgeClass}`}
                        >
                          {engState.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-300">
                        <span>
                          Hr: <strong>{eng.usage?.hourlyUsed ?? '—'}</strong>/{eng.usage?.hourlyLimit ?? '—'}
                        </span>
                        <span>
                          Day: <strong>{eng.usage?.dailyUsed ?? '—'}</strong>/{eng.usage?.dailyLimit ?? '—'}
                        </span>
                        {pacing && (
                          <span className="text-gunmetal-muted">
                            Jitter: {(pacing.minJitterMs / 1000).toFixed(1)}–{(pacing.maxJitterMs / 1000).toFixed(1)}s
                          </span>
                        )}
                      </div>
                      {eng.statusReason && (
                        <p className="text-[11px] text-amber-300/90 break-words">
                          {eng.statusReason}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {versionCheck.status === 'unsupported' && versionCheck.message && (
              <div className="p-2.5 rounded-md bg-rose-950/45 border border-rose-700/70 flex items-start gap-2 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-rose-100 block">
                    Minimum Version Required (v{versionCheck.minVersion}+)
                  </span>
                  <span>{versionCheck.message}</span>
                </div>
              </div>
            )}

            {versionCheck.status === 'outdated' && versionCheck.message && (
              <div className="p-2.5 rounded-md bg-amber-950/40 border border-amber-700/70 flex items-start gap-2 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-100 block">
                    Update Recommended (v{versionCheck.recommendedVersion}+)
                  </span>
                  <span>{versionCheck.message}</span>
                </div>
              </div>
            )}
          </div>
          );
        })()}
      </div>

      <ProviderCapabilitiesFooter providerKey="openfarescraper" />
    </div>
  );
}