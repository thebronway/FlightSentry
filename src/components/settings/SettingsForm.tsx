'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { Settings as SettingsType } from '@/types';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import type { SettingsPreloadData } from '@/services/settings/serverPreload';
import { DEFAULT_SETTINGS_TAB, normalizeSettingsTab, SETTINGS_TABS, SettingsTabId } from './settingsTabs';
import GeneralTab from './GeneralTab';
import DataSourcesTab from './DataSourcesTab';
import SearchPreferencesTab from './SearchPreferencesTab';
import SchedulingTab from './SchedulingTab';
import NotificationsTab from './NotificationsTab';
import EmailScannerTab from './EmailScannerTab';
import SecurityTab from './SecurityTab';
import OnboardingModal from '@/components/onboarding/OnboardingModal';

interface SettingsFormProps {
  initialTab?: SettingsTabId;
  initialData?: SettingsPreloadData | null;
}

export default function SettingsForm({
  initialTab = DEFAULT_SETTINGS_TAB,
  initialData = null,
}: SettingsFormProps) {
  const router = useRouter();
  const params = useParams<{ tab?: string }>();
  const resolvedTab = normalizeSettingsTab(params?.tab) ?? initialTab;

  const [settings, setSettings] = useState<SettingsType | null>(initialData?.settings ?? null);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(resolvedTab);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [cachedScraperHealth, setCachedScraperHealth] = useState<ScraperHealthResponse | null>(
    initialData?.scraperHealth ?? null
  );

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  const handleTabChange = (nextTab: SettingsTabId) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    router.push(`/settings/${nextTab}`);
  };

  // Status & toast states
  const [providerStatus, setProviderStatus] = useState<Record<string, { type: 'success' | 'error'; message: string } | null>>({});
  const [testingChannel, setTestingChannel] = useState<string | null>(null);
  const [channelStatus, setChannelStatus] = useState<Record<string, { type: 'success' | 'error'; message: string } | null>>({});
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastRemainingRef = useRef<number>(0);
  const toastStartedAtRef = useRef<number>(0);
  const toastPausedRef = useRef<boolean>(false);
  const statusTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastSavedRef = useRef<SettingsType | null>(initialData?.settings ?? null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      Object.values(statusTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const formatApiError = (errorField: unknown, fallback: string): string => {
    if (typeof errorField === 'string' && errorField.trim()) return errorField;
    if (Array.isArray(errorField)) {
      const msgs = errorField
        .map((item: any) => (typeof item === 'string' ? item : item?.message))
        .filter(Boolean);
      if (msgs.length > 0) return msgs.join('; ');
    }
    if (errorField && typeof errorField === 'object' && 'message' in errorField) {
      const msg = (errorField as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim()) return msg;
    }
    return fallback;
  };

  const dismissToast = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    toastRemainingRef.current = 0;
    toastPausedRef.current = false;
    setToast(null);
  };

  const scheduleToastDismiss = (durationMs: number) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastRemainingRef.current = durationMs;
    toastStartedAtRef.current = Date.now();
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      toastRemainingRef.current = 0;
      toastPausedRef.current = false;
      setToast(null);
    }, durationMs);
  };

  const pauseToastTimer = () => {
    if (!toastTimerRef.current) return;
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    const elapsed = Date.now() - toastStartedAtRef.current;
    toastRemainingRef.current = Math.max(500, toastRemainingRef.current - elapsed);
    toastPausedRef.current = true;
  };

  const resumeToastTimer = () => {
    if (!toastPausedRef.current || !toast) return;
    toastPausedRef.current = false;
    scheduleToastDismiss(toastRemainingRef.current > 0 ? toastRemainingRef.current : 1500);
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    toastPausedRef.current = false;
    scheduleToastDismiss(type === 'error' ? 8000 : 5000);
  };

  useEffect(() => {
    if (initialData?.settings) return;
    fetch('/api/settings', { cache: 'no-store' })
      .then(res => {
        if (res.status === 401) {
          const nextPath = encodeURIComponent(`/settings/${initialTab}`);
          window.location.assign(`/login?next=${nextPath}`);
          return null;
        }
        if (!res.ok) return null;
        return res.json();
      })
      .then(data => {
        if (!data) return;
        const allKeys = ['serpapi', 'searchapi', 'openfarescraper'];
        const normalized = (data.dataSourceStrategy || '')
          .split(',')
          .map((s: string) => s.trim())
          .filter((s: string) => allKeys.includes(s));
        const existing: string[] = [];
        normalized.forEach((k: string) => {
          if (!existing.includes(k)) existing.push(k);
        });
        allKeys.forEach(k => {
          if (!existing.includes(k)) existing.push(k);
        });
        const full = { ...data, dataSourceStrategy: existing.join(',') };
        setSettings(full);
        lastSavedRef.current = full;
      });
  }, []);

  const persistSettings = async (updatedSettings: SettingsType): Promise<boolean> => {
    try {
      const prev = lastSavedRef.current;
      const patch: Record<string, unknown> = {};
      if (prev) {
        for (const [key, val] of Object.entries(updatedSettings)) {
          if (key.startsWith('has') || key.startsWith('masked') || key === 'id') continue;
          if ((prev as any)[key] !== val) {
            patch[key] = val;
          }
        }
      }
      if (prev && Object.keys(patch).length === 0) {
        return true;
      }

      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prev ? patch : updatedSettings),
      });
      if (res.ok) {
        const saved = await res.json();
        setSettings(saved);
        lastSavedRef.current = saved;
        return true;
      }
      const data = await res.json().catch(() => ({}));
      showToast('Error saving settings: ' + formatApiError(data.error, 'Failed to save'), 'error');
      return false;
    } catch (err: any) {
      showToast('Network error saving settings: ' + (err?.message || 'Network error'), 'error');
      return false;
    }
  };

  const handleAutoSave = async (
    updatedSettings: SettingsType,
    statusKey?: string,
    pillMessage?: string,
    toastMessage?: string
  ) => {
    setSettings(updatedSettings);
    if (statusKey) {
      setProviderStatus(prev => ({ ...prev, [statusKey]: null }));
    }
    const ok = await persistSettings(updatedSettings);
    if (ok) {
      if (statusKey && pillMessage) {
        setProviderStatus(prev => ({
          ...prev,
          [statusKey]: { type: 'success', message: pillMessage },
        }));
        if (statusTimersRef.current[statusKey]) {
          clearTimeout(statusTimersRef.current[statusKey]);
        }
        statusTimersRef.current[statusKey] = setTimeout(() => {
          setProviderStatus(prev => ({ ...prev, [statusKey]: null }));
          delete statusTimersRef.current[statusKey];
        }, 3500);
      }
      showToast(toastMessage || 'Settings saved', 'success');
    }
  };

  const handleAdjustUsage = async (
    provider: 'serpapi' | 'searchapi',
    mode: 'increment' | 'set',
    value: number
  ) => {
    const providerLabels: Record<'serpapi' | 'searchapi', string> = {
      serpapi: 'SerpAPI',
      searchapi: 'SearchApi.io',
    };
    setProviderStatus(prev => ({ ...prev, [provider]: null }));
    try {
      const res = await fetch('/api/settings/datasource-usage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, mode, value }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showToast(
          `Error updating usage: API endpoint returned HTTP ${res.status} (ensure src/app/api/settings/datasource-usage/route.ts exists and rebuild container)`,
          'error'
        );
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setSettings(data);
        lastSavedRef.current = data;
        setProviderStatus(prev => ({
          ...prev,
          [provider]: { type: 'success', message: 'Saved!' },
        }));
        if (statusTimersRef.current[provider]) {
          clearTimeout(statusTimersRef.current[provider]);
        }
        statusTimersRef.current[provider] = setTimeout(() => {
          setProviderStatus(prev => ({ ...prev, [provider]: null }));
          delete statusTimersRef.current[provider];
        }, 3500);
        const label = providerLabels[provider];
        const msg =
          mode === 'increment'
            ? `${label}: logged +${value} ${value === 1 ? 'query' : 'queries'}`
            : `${label}: queries used set to ${value}`;
        showToast(msg, 'success');
      } else {
        showToast('Error updating usage: ' + formatApiError(data.error, 'Failed to update'), 'error');
      }
    } catch (err: any) {
      showToast('Network error updating usage: ' + err.message, 'error');
    }
  };

  const handleTestChannel = async (channelKey: 'discord' | 'slack' | 'generic' | 'smtp') => {
    if (!settings) return;
    setTestingChannel(channelKey);
    setChannelStatus(prev => ({ ...prev, [channelKey]: null }));

    try {
      const res = await fetch('/api/settings/test-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, channel: channelKey }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setChannelStatus(prev => ({
          ...prev,
          [channelKey]: { type: 'success', message: 'Test notification delivered!' },
        }));
        showToast(`Test alert delivered via ${channelKey.toUpperCase()}`, 'success');
      } else {
        setChannelStatus(prev => ({
          ...prev,
          [channelKey]: { type: 'error', message: data.error || 'Test notification failed.' },
        }));
        showToast(`Notification test failed: ${data.error || 'Check credentials'}`, 'error');
      }
    } catch (err: any) {
      setChannelStatus(prev => ({
        ...prev,
        [channelKey]: { type: 'error', message: err.message || 'Network error during test.' },
      }));
      showToast('Network error during test: ' + err.message, 'error');
    } finally {
      setTestingChannel(null);
    }
  };

  if (!settings) return <div className="text-center py-10 text-gunmetal-muted text-sm">Loading settings...</div>;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-0 bg-gunmetal-canvas/70 sm:bg-transparent border border-gunmetal-border sm:border-0 sm:border-b sm:border-gunmetal-border p-1.5 sm:p-0 rounded-lg sm:rounded-none"
      >
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => handleTabChange(tab.id)}
            className={`min-h-[44px] px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-xs sm:text-sm rounded-md sm:rounded-none transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-gunmetal-border sm:bg-transparent sm:border-b-2 sm:border-slate-300 text-slate-100 font-semibold shadow-sm sm:shadow-none'
                : 'text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-border/50 sm:hover:bg-gunmetal-canvas/70 sm:rounded-t-md'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'general' && (
        <GeneralTab
          settings={settings}
          initialFlights={initialData?.flights}
          initialUpdateStatus={initialData?.updateStatus}
          onChange={setSettings}
          onAutoSave={handleAutoSave}
          onLaunchOnboarding={() => setShowOnboarding(true)}
        />
      )}

      {activeTab === 'data-sources' && (
        <DataSourcesTab
          settings={settings}
          onChange={setSettings}
          providerStatus={providerStatus}
          cachedScraperHealth={cachedScraperHealth}
          onScraperHealthUpdated={setCachedScraperHealth}
          onAutoSave={handleAutoSave}
          onAdjustUsage={handleAdjustUsage}
          onNotify={showToast}
        />
      )}

      {activeTab === 'scheduling' && (
        <SchedulingTab
          settings={settings}
          initialPastSummary={initialData?.pastFlightsSummary}
          onChange={setSettings}
          onAutoSave={handleAutoSave}
          onNotify={showToast}
        />
      )}

      {activeTab === 'search-preferences' && (
        <SearchPreferencesTab
          settings={settings}
          onChange={setSettings}
          onAutoSave={handleAutoSave}
        />
      )}

      {activeTab === 'notifications' && (
        <NotificationsTab
          settings={settings}
          onChange={setSettings}
          testingChannel={testingChannel}
          channelStatus={channelStatus}
          onTestChannel={handleTestChannel}
          onAutoSave={handleAutoSave}
        />
      )}

      {activeTab === 'email-scanner' && (
        <EmailScannerTab
          settings={settings}
          initialAccounts={initialData?.imapAccounts}
          initialScanLogs={initialData?.emailScanLogs}
          onChange={setSettings}
          onAutoSave={handleAutoSave}
          onNotify={showToast}
        />
      )}

      {activeTab === 'security' && (
        <SecurityTab
          initialSecurity={initialData?.security}
          onNotify={showToast}
        />
      )}

      <OnboardingModal
        isOpen={showOnboarding}
        launchContext="settings"
        settings={settings}
        initialScraperHealth={cachedScraperHealth}
        initialImapAccounts={initialData?.imapAccounts}
        initialAuthStatus={initialData?.security?.status ?? null}
        initialPastSummary={initialData?.pastFlightsSummary}
        onSettingsUpdated={(updated) => {
          setSettings(updated);
          lastSavedRef.current = updated;
        }}
        onDismiss={(updated) => {
          if (updated) {
            setSettings(updated);
            lastSavedRef.current = updated;
          }
          setShowOnboarding(false);
        }}
        onNavigateToSettingsTab={(tab) => {
          setShowOnboarding(false);
          handleTabChange(tab);
        }}
        onComplete={(updated) => {
          if (updated) {
            setSettings(updated);
            lastSavedRef.current = updated;
          }
          setShowOnboarding(false);
          router.push('/dashboard');
        }}
      />

      {/* Floating In-App Toast */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          onMouseEnter={pauseToastTimer}
          onMouseLeave={resumeToastTimer}
          onFocus={pauseToastTimer}
          onBlur={resumeToastTimer}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <div
            className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-2xl shadow-black/80 backdrop-blur-md text-sm font-semibold max-w-full sm:max-w-md ${
              toast.type === 'success'
                ? 'bg-gunmetal-card/95 border-emerald-500/80 text-slate-100 ring-1 ring-emerald-500/40'
                : 'bg-gunmetal-card/95 border-rose-500/80 text-slate-100 ring-1 ring-rose-500/40'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            )}
            <span className="min-w-0 flex-1 break-words">{toast.message}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="min-h-[36px] min-w-[36px] -mr-1.5 -my-1.5 inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors flex-shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}