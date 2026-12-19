'use client';

import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, FlaskConical } from 'lucide-react';
import DevTesterNav from '@/components/common/DevTesterNav';
import { buildOfsPresetCatalog, getOfsPresetsForMode, OfsHealthDiagnosticResponse, OfsScrapeDiagnosticResponse, OfsSuiteMode, OfsTestCaseInput } from '@/services/providers/ofsTester';
import { readJsonResponse } from '@/utils/httpResponse';
import OfsCaseRowCard, { OfsCaseRunState } from './OfsCaseRowCard';
import OfsHealthAuditCard from './OfsHealthAuditCard';
import OfsSuiteControlBar, { OfsRunSummaryStats } from './OfsSuiteControlBar';
import { OPENFARESCRAPER_MIN_VERSION } from '@/utils/openFareScraperVersion';

interface OfsTestWorkspaceProps {
  currency: string;
  defaultAnchorDate: string;
  scraperConfigured: boolean;
  scraperEnabled: boolean;
}

type ResultFilter = 'all' | 'selected' | 'pass' | 'warn' | 'fail';

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export default function OfsTestWorkspace({
  currency,
  defaultAnchorDate,
  scraperConfigured,
  scraperEnabled,
}: OfsTestWorkspaceProps) {
  const [anchorDate, setAnchorDate] = useState(defaultAnchorDate);
  const [activeMode, setActiveMode] = useState<OfsSuiteMode>('smoke');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    getOfsPresetsForMode('smoke', defaultAnchorDate).map((c) => c.id)
  );
  const [cooldownSec, setCooldownSec] = useState<number>(2);
  const [includeRawDom, setIncludeRawDom] = useState<boolean>(false);
  const [countUsage, setCountUsage] = useState<boolean>(false);
  const [overrideUrl, setOverrideUrl] = useState<string>('');
  const [overrideApiKey, setOverrideApiKey] = useState<string>('');

  const [isProbingHealth, setIsProbingHealth] = useState(false);
  const [isRunningSuite, setIsRunningSuite] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const [healthReport, setHealthReport] = useState<OfsHealthDiagnosticResponse | null>(null);
  const [caseStates, setCaseStates] = useState<Record<string, OfsCaseRunState>>({});
  const [caseResults, setCaseResults] = useState<Record<string, OfsScrapeDiagnosticResponse>>({});
  const [summary, setSummary] = useState<OfsRunSummaryStats | null>(null);
  const [filter, setFilter] = useState<ResultFilter>('all');

  const abortRef = useRef<AbortController | null>(null);

  const catalog = useMemo(() => buildOfsPresetCatalog(anchorDate), [anchorDate]);

  const buildOverridesPayload = () => {
    const cleanUrl = overrideUrl.trim();
    const cleanKey = overrideApiKey.trim();
    if (!cleanUrl && !cleanKey) return undefined;
    return {
      ...(cleanUrl ? { scraperUrl: cleanUrl } : {}),
      ...(cleanKey ? { apiKey: cleanKey } : {}),
    };
  };

  const handleSelectMode = (mode: OfsSuiteMode) => {
    setActiveMode(mode);
    setSelectedIds(getOfsPresetsForMode(mode, anchorDate).map((c) => c.id));
  };

  const handleToggleCase = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const executeHealthCheck = async (signal?: AbortSignal): Promise<OfsHealthDiagnosticResponse | null> => {
    const res = await fetch('/api/dev/ofs-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'health',
        overrides: buildOverridesPayload(),
      }),
      signal,
    });

    const parsed = await readJsonResponse<OfsHealthDiagnosticResponse>(
      res,
      'Failed to execute OpenFareScraper health check.'
    );
    if (!parsed.ok || !parsed.data) {
      throw new Error(parsed.errorMessage || `Health check failed with HTTP ${res.status}`);
    }
    setHealthReport(parsed.data);
    return parsed.data;
  };

  const handleProbeHealth = async () => {
    if (isProbingHealth || isRunningSuite) return;
    setIsProbingHealth(true);
    setRequestError(null);

    try {
      await executeHealthCheck();
    } catch (err: any) {
      setRequestError(err?.message || 'Network error probing OpenFareScraper health.');
    } finally {
      setIsProbingHealth(false);
    }
  };

  const executeCasesSequentially = async (casesToRun: OfsTestCaseInput[]) => {
    if (casesToRun.length === 0 || isRunningSuite || isProbingHealth) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunningSuite(true);
    setRequestError(null);

    const suiteStartMs = Date.now();
    const initialStates: Record<string, OfsCaseRunState> = {};
    for (const c of casesToRun) {
      initialStates[c.id] = 'queued';
    }
    setCaseStates((prev) => ({ ...prev, ...initialStates }));
    setSummary({
      completed: 0,
      total: casesToRun.length,
      passed: 0,
      warned: 0,
      failed: 0,
      elapsedMs: 0,
    });

    try {
      const health = await executeHealthCheck(controller.signal);
      if (!health || !health.reachable || health.versionEvaluation?.isBlocked) {
        setCaseStates((prev) => {
          const next = { ...prev };
          for (const c of casesToRun) next[c.id] = 'aborted';
          return next;
        });
        setRequestError(
          health?.errorMessage ||
            health?.versionEvaluation?.message ||
            'OpenFareScraper pre-flight health check failed; suite aborted before issuing scrapes.'
        );
        return;
      }

      let completed = 0;
      let passed = 0;
      let warned = 0;
      let failed = 0;

      for (let i = 0; i < casesToRun.length; i++) {
        if (controller.signal.aborted) break;
        const currentCase: OfsTestCaseInput = {
          ...casesToRun[i],
          includeRawDom,
        };

        setCaseStates((prev) => ({ ...prev, [currentCase.id]: 'running' }));

        try {
          const res = await fetch('/api/dev/ofs-test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'scrape',
              testCase: currentCase,
              countUsage,
              overrides: buildOverridesPayload(),
            }),
            signal: controller.signal,
          });

          const parsed = await readJsonResponse<OfsScrapeDiagnosticResponse>(
            res,
            `Failed to execute test case "${currentCase.title}".`
          );

          if (!parsed.ok || !parsed.data) {
            throw new Error(parsed.errorMessage || `HTTP ${res.status}`);
          }

          const report = parsed.data;
          completed += 1;
          if (report.overallStatus === 'pass') passed += 1;
          else if (report.overallStatus === 'warn') warned += 1;
          else failed += 1;

          setCaseResults((prev) => ({ ...prev, [currentCase.id]: report }));
          setCaseStates((prev) => ({ ...prev, [currentCase.id]: 'done' }));
          setSummary({
            completed,
            total: casesToRun.length,
            passed,
            warned,
            failed,
            elapsedMs: Date.now() - suiteStartMs,
          });
        } catch (caseErr: any) {
          if (controller.signal.aborted || caseErr?.name === 'AbortError') {
            break;
          }
          completed += 1;
          failed += 1;
          setCaseStates((prev) => ({ ...prev, [currentCase.id]: 'done' }));
          setSummary({
            completed,
            total: casesToRun.length,
            passed,
            warned,
            failed,
            elapsedMs: Date.now() - suiteStartMs,
          });
          setRequestError(caseErr?.message || `Error executing case ${currentCase.id}`);
        }

        if (i < casesToRun.length - 1 && !controller.signal.aborted && cooldownSec > 0) {
          await waitWithAbort(cooldownSec * 1000, controller.signal);
        }
      }

      if (controller.signal.aborted) {
        setCaseStates((prev) => {
          const next = { ...prev };
          for (const c of casesToRun) {
            if (next[c.id] === 'queued' || next[c.id] === 'running') {
              next[c.id] = 'aborted';
            }
          }
          return next;
        });
      } else {
        // Refresh post-suite rolling quota telemetry quietly
        await executeHealthCheck().catch(() => null);
      }
    } catch (err: any) {
      if (!controller.signal.aborted && err?.name !== 'AbortError') {
        setRequestError(err?.message || 'Unexpected error executing OpenFareScraper suite.');
      }
    } finally {
      abortRef.current = null;
      setIsRunningSuite(false);
    }
  };

  const handleRunSelectedSuite = () => {
    const selectedCases = catalog.filter((c) => selectedIds.includes(c.id));
    void executeCasesSequentially(selectedCases);
  };

  const handleRunSingleCase = (testCase: OfsTestCaseInput) => {
    void executeCasesSequentially([testCase]);
  };

  const handleStopSuite = () => {
    abortRef.current?.abort();
  };

  const visibleCases = useMemo(() => {
    return catalog.filter((c) => {
      if (filter === 'selected') return selectedIds.includes(c.id);
      if (filter === 'pass') return caseResults[c.id]?.overallStatus === 'pass';
      if (filter === 'warn') return caseResults[c.id]?.overallStatus === 'warn';
      if (filter === 'fail') return caseResults[c.id]?.overallStatus === 'fail';
      return true;
    });
  }, [catalog, filter, selectedIds, caseResults]);

  return (
    <div className="space-y-6">
      <DevTesterNav active="ofs-test" />

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-100">
              Dev OpenFareScraper Diagnostic Suite
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded border bg-amber-950/60 text-amber-300 border-amber-700/70">
              <FlaskConical className="w-3.5 h-3.5 text-amber-400" />
              <span>ENABLE_API_TESTER=true</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gunmetal-muted mt-1">
            Sequential end-to-end diagnostic runner for OpenFareScraper <span className="font-mono text-slate-300">v{OPENFARESCRAPER_MIN_VERSION}+</span> across Google Flights &amp; KAYAK engines, baggage proxies, round-trip slices, flexible windows, cabin tiers, and schema guards.
          </p>
        </div>
      </div>

      {/* Suite Mode & Execution Controls */}
      <OfsSuiteControlBar
        activeMode={activeMode}
        selectedCount={selectedIds.length}
        totalCatalogCount={catalog.length}
        anchorDate={anchorDate}
        cooldownSec={cooldownSec}
        includeRawDom={includeRawDom}
        countUsage={countUsage}
        scraperConfigured={scraperConfigured}
        scraperEnabled={scraperEnabled}
        overrideUrl={overrideUrl}
        overrideApiKey={overrideApiKey}
        isRunningSuite={isRunningSuite}
        isProbingHealth={isProbingHealth}
        summary={summary}
        onSelectMode={handleSelectMode}
        onSelectAllCases={() => setSelectedIds(catalog.map((c) => c.id))}
        onClearSelection={() => setSelectedIds([])}
        onAnchorDateChange={setAnchorDate}
        onCooldownChange={setCooldownSec}
        onToggleIncludeRawDom={setIncludeRawDom}
        onToggleCountUsage={setCountUsage}
        onOverrideUrlChange={setOverrideUrl}
        onOverrideApiKeyChange={setOverrideApiKey}
        onClearOverrides={() => {
          setOverrideUrl('');
          setOverrideApiKey('');
        }}
        onProbeHealth={() => void handleProbeHealth()}
        onRunSuite={handleRunSelectedSuite}
        onStopSuite={handleStopSuite}
      />

      {requestError && (
        <div className="p-4 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-start gap-3 text-xs sm:text-sm text-rose-200">
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="break-words">{requestError}</div>
        </div>
      )}

      {healthReport && <OfsHealthAuditCard report={healthReport} />}

      {/* Test Case Catalog List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            2. Diagnostic Test Catalog ({visibleCases.length} Shown · {selectedIds.length} Selected)
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${catalog.length})` },
                { id: 'selected', label: `Selected (${selectedIds.length})` },
                { id: 'pass', label: 'Passed' },
                { id: 'warn', label: 'Warnings' },
                { id: 'fail', label: 'Failed' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  filter === pill.id
                    ? 'bg-gunmetal-card border border-slate-500 text-slate-100'
                    : 'bg-gunmetal-canvas border border-gunmetal-border text-gunmetal-muted hover:text-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {visibleCases.map((tc) => {
            const catalogIdx = catalog.findIndex((item) => item.id === tc.id);
            return (
              <OfsCaseRowCard
                key={tc.id}
                index={catalogIdx}
                testCase={tc}
                selected={selectedIds.includes(tc.id)}
                runState={caseStates[tc.id] || 'idle'}
                result={caseResults[tc.id]}
                fallbackCurrency={currency}
                busy={isRunningSuite || isProbingHealth}
                onToggleSelect={handleToggleCase}
                onRunSingle={handleRunSingleCase}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}