'use client';

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Server } from 'lucide-react';
import { OfsAssertionStatus, OfsHealthDiagnosticResponse } from '@/services/providers/ofsTester';
import { formatRoutingModeLabel, getCooldownEngines, resolveScraperCircuitBreakerActive, resolveScraperUsageSummary } from '@/utils/openFareScraperHealth';
import { OPENFARESCRAPER_MIN_VERSION } from '@/utils/openFareScraperVersion';

interface OfsHealthAuditCardProps {
  report: OfsHealthDiagnosticResponse;
}

const STATUS_STYLES: Record<
  OfsAssertionStatus,
  { badge: string; label: string; icon: React.ReactNode }
> = {
  pass: {
    badge: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70',
    label: 'HEALTHY',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />,
  },
  warn: {
    badge: 'bg-amber-950/60 text-amber-300 border-amber-700/70',
    label: 'WARNING',
    icon: <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />,
  },
  fail: {
    badge: 'bg-rose-950/60 text-rose-300 border-rose-700/70',
    label: 'FAILED',
    icon: <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />,
  },
};

export default function OfsHealthAuditCard({ report }: OfsHealthAuditCardProps) {
  const overall = STATUS_STYLES[report.overallStatus];
  const health = report.health;
  const usage = resolveScraperUsageSummary(health);
  const cbActive = resolveScraperCircuitBreakerActive(health);
  const cooldownEngines = getCooldownEngines(health);

  return (
    <div className="bg-gunmetal-card border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gunmetal-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Server className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            Pre-Flight Health &amp; v{OPENFARESCRAPER_MIN_VERSION} Contract Audit
          </h2>
          <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold ${overall.badge}`}>
            {overall.label}
          </span>
          {health && (
            <span className="px-2 py-0.5 rounded border text-xs font-mono bg-gunmetal-canvas border-gunmetal-border text-slate-200">
              v{health.version} ({health.apiVersion})
            </span>
          )}
          {health?.routingMode && (
            <span className="px-2 py-0.5 rounded border text-xs font-semibold bg-sky-950/60 text-sky-300 border-sky-800/60">
              {formatRoutingModeLabel(health.routingMode)}
            </span>
          )}
        </div>
        <span className="text-xs font-mono text-gunmetal-muted">
          Latency: {report.durationMs}ms · {report.credentialSource === 'temporary' ? 'Temp Override' : 'Saved Key'}
        </span>
      </div>

      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-mono">
          <div className="p-2.5 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border">
            <span className="block text-[10px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
              State &amp; Queue
            </span>
            <span className="text-slate-100 font-semibold">
              {health.state.toUpperCase()} · Queue {health.queueDepth}
            </span>
            <span className="block text-[11px] text-gunmetal-muted mt-0.5">
              Failback: {health.googleFailbackToKayak ? 'ON' : 'OFF'}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border">
            <span className="block text-[10px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
              Circuit Breaker
            </span>
            <span className={cbActive || cooldownEngines.length > 0 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-semibold'}>
              {cbActive
                ? 'Active (All Eligible)'
                : cooldownEngines.length > 0
                ? `Partial (${cooldownEngines.join(', ')})`
                : 'Inactive'}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border">
            <span className="block text-[10px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
              Google Flights Engine
            </span>
            <span className="text-slate-100 font-semibold">
              {health.engines?.google
                ? `${health.engines.google.state} · Hr ${health.engines.google.usage.hourlyUsed}/${health.engines.google.usage.hourlyLimit} · Day ${health.engines.google.usage.dailyUsed}/${health.engines.google.usage.dailyLimit}`
                : '—'}
            </span>
            {health.pacing?.google && (
              <span className="block text-[11px] text-gunmetal-muted mt-0.5">
                Jitter {(health.pacing.google.minJitterMs / 1000).toFixed(1)}–{(health.pacing.google.maxJitterMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>

          <div className="p-2.5 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border">
            <span className="block text-[10px] font-sans uppercase tracking-wider text-gunmetal-muted mb-0.5">
              KAYAK Engine
            </span>
            <span className="text-slate-100 font-semibold">
              {health.engines?.kayak
                ? `${health.engines.kayak.state} · Hr ${health.engines.kayak.usage.hourlyUsed}/${health.engines.kayak.usage.hourlyLimit} · Day ${health.engines.kayak.usage.dailyUsed}/${health.engines.kayak.usage.dailyLimit}`
                : '—'}
            </span>
            {health.pacing?.kayak && (
              <span className="block text-[11px] text-gunmetal-muted mt-0.5">
                Jitter {(health.pacing.kayak.minJitterMs / 1000).toFixed(1)}–{(health.pacing.kayak.maxJitterMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
        </div>
      )}

      {usage && (
        <div className="text-xs font-mono text-gunmetal-muted">
          Eligible Pool Summary: Hourly <strong className="text-slate-200">{usage.hourlyUsed}/{usage.hourlyLimit}</strong> · Daily{' '}
          <strong className="text-slate-200">{usage.dailyUsed}/{usage.dailyLimit}</strong>
        </div>
      )}

      {/* Health Assertions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {report.assertions.map((item) => {
          const st = STATUS_STYLES[item.status];
          return (
            <div
              key={item.id}
              className="p-2.5 rounded-lg bg-gunmetal-canvas/60 border border-gunmetal-border flex items-start gap-2 text-xs"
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
    </div>
  );
}