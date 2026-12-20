'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Settings as SettingsType } from '@/types';
import { diffSettingsPatch, normalizeStrategyOrder } from '@/utils/settingsHelpers';
import { rememberSavedSettings, resolveInitialSettings, shouldApplyFetchedSettings } from '@/utils/savedSettingsMemory';
import { announceDataSources } from '@/utils/settingsLink';
import { useToast } from '@/hooks/useToast';
import { useWizardUrlState } from '@/hooks/useWizardUrlState';
import FloatingToast from '@/components/common/FloatingToast';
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
import DataTab from './DataTab';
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

  const [openedSettings] = useState<SettingsType | null>(() =>
    resolveInitialSettings(initialData?.settings ?? null)
  );
  const [settings, setSettings] = useState<SettingsType | null>(openedSettings);
  const currentSettingsRef = useRef<SettingsType | null>(settings);
  currentSettingsRef.current = settings;
  const [activeTab, setActiveTab] = useState<SettingsTabId>(resolvedTab);
  const {
    isOpen: showOnboarding,
    stepId: wizardStepId,
    openWizard,
    setWizardStep,
    closeWizard,
  } = useWizardUrlState();
  const [cachedScraperHealth, setCachedScraperHealth] = useState<ScraperHealthResponse | null>(
    initialData?.scraperHealth ?? null
  );

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  useEffect(() => {
    const handlePopState = () => {
      const match = window.location.pathname.match(/^\/settings\/([^/]+)/);
      const next = normalizeSettingsTab(match?.[1]);
      if (next) {
        setActiveTab(next);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleTabChange = (nextTab: SettingsTabId) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', `/settings/${nextTab}`);
    }
  };

  // Status & toast states
  const [providerStatus, setProviderStatus] = useState<Record<string, { type: 'success' | 'error'; message: string } | null>>({});
  const [testingChannel, setTestingChannel] = useState<string | null>(null);
  const { toast, showToast, dismissToast, pauseToastTimer, resumeToastTimer } = useToast();

  const statusTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastSavedRef = useRef<SettingsType | null>(openedSettings);

  const applySavedSettings = (saved: SettingsType) => {
    setSettings(saved);
    lastSavedRef.current = saved;
    rememberSavedSettings(saved);
    announceDataSources(saved);
  };

  useEffect(() => {
    return () => {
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

  useEffect(() => {
    let cancelled = false;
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
        if (!data || cancelled) return;
        const full = { ...data, dataSourceStrategy: normalizeStrategyOrder(data.dataSourceStrategy) };
        if (shouldApplyFetchedSettings(openedSettings, currentSettingsRef.current, full)) {
          applySavedSettings(full);
        }
      })
      .catch(() => {
        // Keep showing the preloaded settings on transient network errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistSettings = async (updatedSettings: SettingsType): Promise<boolean> => {
    try {
      const prev = lastSavedRef.current;
      const patch = diffSettingsPatch(prev, updatedSettings);
      if (prev && Object.keys(patch).length === 0) {
        return true;
      }

      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const saved = await res.json();
        applySavedSettings(saved);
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
          `Error updating usage: unexpected server response (HTTP ${res.status})`,
          'error'
        );
        return;
      }
      const data = await res.json();
      if (res.ok) {
        applySavedSettings(data);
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

    try {
      const res = await fetch('/api/settings/test-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, channel: channelKey }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Test alert delivered via ${channelKey.toUpperCase()}`, 'success');
      } else {
        showToast(`Notification test failed: ${data.error || 'Check credentials'}`, 'error');
      }
    } catch (err: any) {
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
          onLaunchOnboarding={() => openWizard('welcome')}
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

      {activeTab === 'data' && (
        <DataTab
          initialAutoSnapshots={initialData?.autoSnapshots}
          onSettingsImported={(updated) => {
            const normalized = {
              ...updated,
              dataSourceStrategy: normalizeStrategyOrder(updated.dataSourceStrategy),
            };
            applySavedSettings(normalized);
          }}
          onNotify={showToast}
        />
      )}

      <OnboardingModal
        isOpen={showOnboarding}
        activeStepId={wizardStepId}
        settings={settings}
        initialScraperHealth={cachedScraperHealth}
        initialImapAccounts={initialData?.imapAccounts}
        initialAuthStatus={initialData?.security?.status ?? null}
        initialPastSummary={initialData?.pastFlightsSummary}
        onSettingsUpdated={(updated) => {
          applySavedSettings(updated);
        }}
        onBackupRestored={() => {
          setCachedScraperHealth(null);
        }}
        onStepChange={setWizardStep}
        onDismiss={(updated) => {
          if (updated) {
            applySavedSettings(updated);
          }
          closeWizard();
        }}
        onNavigateToSettingsTab={(tab) => {
          closeWizard({ replace: true });
          handleTabChange(tab);
        }}
        onComplete={(updated) => {
          if (updated) {
            applySavedSettings(updated);
          }
          closeWizard({ replace: true });
          router.push('/dashboard');
        }}
      />

      {/* Floating In-App Toast */}
      <FloatingToast
        toast={toast}
        onDismiss={dismissToast}
        onPause={pauseToastTimer}
        onResume={resumeToastTimer}
      />
    </div>
  );
}