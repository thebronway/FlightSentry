'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { Settings as SettingsType } from '@/types';
import { QuotaPauseKey, QuotaSourceItem } from './types';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import { resolveScraperUsageSummary } from '@/utils/openFareScraperHealth';
import { isAnyModalOpen, subscribeModalState } from '@/components/common/modalState';
import { setPreferenceCookie } from '@/utils/clientCookies';
import QuotaRibbonHeader from './QuotaRibbonHeader';
import QuotaSourceCard from './QuotaSourceCard';

interface Props {
  refreshTrigger?: number;
  initialSettings?: SettingsType | null;
  initialScraperHealth?: ScraperHealthResponse | null;
  initialCollapsed?: boolean;
  isModalOpen?: boolean;
  onSettingsChange?: (settings: SettingsType) => void;
}

const STORAGE_KEY = 'flightsentry_quota_ribbon_collapsed';
const SCRAPER_HEALTH_CACHE_KEY = 'flightsentry_scraper_health_cache';

function QuotaRibbon({
  refreshTrigger = 0,
  initialSettings = null,
  initialScraperHealth = null,
  initialCollapsed,
  isModalOpen = false,
  onSettingsChange,
}: Props) {
  const [settings, setSettings] = useState<SettingsType | null>(initialSettings);
  const [isCollapsed, setIsCollapsed] = useState(initialCollapsed ?? true);
  const [scraperHealth, setScraperHealth] = useState<ScraperHealthResponse | null>(
    initialScraperHealth
  );
  const [isHealthLoading, setIsHealthLoading] = useState<boolean>(() => {
    if (initialScraperHealth) return false;
    if (!initialSettings) return true;
    return (
      initialSettings.openfareScraperEnabled === 1 &&
      Boolean((initialSettings.openfareScraperUrl || '').trim()) &&
      Boolean(initialSettings.hasOpenfareScraperApiKey || (initialSettings.openfareScraperApiKey || '').trim())
    );
  });
  const pendingModalRefreshRef = useRef(false);

  useEffect(() => {
    if (initialCollapsed === undefined) {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored !== null) {
          const next = stored === 'true';
          setIsCollapsed(next);
          setPreferenceCookie('flightsentry_quota_collapsed', String(next));
        }
      } catch {}
    }

    if (!initialScraperHealth) {
      try {
        const cached = sessionStorage.getItem(SCRAPER_HEALTH_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as ScraperHealthResponse;
          if (parsed && typeof parsed.state === 'string') {
            setScraperHealth(parsed);
            setIsHealthLoading(false);
          }
        }
      } catch {}
    }
  }, []);

  const handleToggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
        setPreferenceCookie('flightsentry_quota_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const fetchRemoteScraperHealth = async (currentSettings: SettingsType) => {
    const enabled = currentSettings.openfareScraperEnabled === 1;
    const hasUrl = Boolean((currentSettings.openfareScraperUrl || '').trim());
    const hasKey = Boolean(
      currentSettings.hasOpenfareScraperApiKey || (currentSettings.openfareScraperApiKey || '').trim()
    );
    if (!enabled || !hasUrl || !hasKey) {
      setScraperHealth(null);
      setIsHealthLoading(false);
      try {
        sessionStorage.removeItem(SCRAPER_HEALTH_CACHE_KEY);
      } catch {}
      return;
    }

    try {
      const res = await fetch('/api/settings/test-scraper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.health) {
          const nextHealth = data.health as ScraperHealthResponse;
          setScraperHealth(prev => {
            const prevUsage = resolveScraperUsageSummary(prev);
            const nextUsage = resolveScraperUsageSummary(nextHealth);
            if (
              prev &&
              prev.state === nextHealth.state &&
              prev.paused === nextHealth.paused &&
              prev.version === nextHealth.version &&
              prev.queueDepth === nextHealth.queueDepth &&
              prevUsage?.hourlyUsed === nextUsage?.hourlyUsed &&
              prevUsage?.hourlyLimit === nextUsage?.hourlyLimit &&
              prevUsage?.dailyUsed === nextUsage?.dailyUsed &&
              prevUsage?.dailyLimit === nextUsage?.dailyLimit &&
              prev.routingMode === nextHealth.routingMode &&
              prev.googleFailbackToKayak === nextHealth.googleFailbackToKayak &&
              prev.engines?.google?.state === nextHealth.engines?.google?.state &&
              prev.engines?.kayak?.state === nextHealth.engines?.kayak?.state &&
              prev.engines?.google?.usage?.hourlyUsed === nextHealth.engines?.google?.usage?.hourlyUsed &&
              prev.engines?.google?.usage?.dailyUsed === nextHealth.engines?.google?.usage?.dailyUsed &&
              prev.engines?.kayak?.usage?.hourlyUsed === nextHealth.engines?.kayak?.usage?.hourlyUsed &&
              prev.engines?.kayak?.usage?.dailyUsed === nextHealth.engines?.kayak?.usage?.dailyUsed
            ) {
              return prev;
            }
            return nextHealth;
          });
          try {
            sessionStorage.setItem(SCRAPER_HEALTH_CACHE_KEY, JSON.stringify(nextHealth));
          } catch {}
        } else {
          setScraperHealth(prev => (prev === null ? prev : null));
          try {
            sessionStorage.removeItem(SCRAPER_HEALTH_CACHE_KEY);
          } catch {}
        }
      } else {
        setScraperHealth(prev => (prev === null ? prev : null));
        try {
          sessionStorage.removeItem(SCRAPER_HEALTH_CACHE_KEY);
        } catch {}
      }
    } catch {
      setScraperHealth(prev => (prev === null ? prev : null));
    } finally {
      setIsHealthLoading(false);
    }
  };

  const fetchSettings = async () => {
    const res = await fetch('/api/settings', { cache: 'no-store' });
    if (res.ok) {
      const data: SettingsType = await res.json();
      setSettings(prev => {
        if (prev) {
          const keys = Object.keys(data) as Array<keyof SettingsType>;
          let changed = false;
          for (const k of keys) {
            if (prev[k] !== data[k]) {
              changed = true;
              break;
            }
          }
          if (!changed) return prev;
        }
        onSettingsChange?.(data);
        return data;
      });
      void fetchRemoteScraperHealth(data);
    }
  };

  useEffect(() => {
    if (!initialSettings) return;
    if (isModalOpen || isAnyModalOpen()) {
      pendingModalRefreshRef.current = true;
      return;
    }
    setSettings(prev => {
      if (!prev) return initialSettings;
      const keys = Object.keys(initialSettings) as Array<keyof SettingsType>;
      for (const k of keys) {
        if (prev[k] !== initialSettings[k]) return initialSettings;
      }
      return prev;
    });
  }, [initialSettings, isModalOpen]);

  useEffect(() => {
    if (refreshTrigger === 0) {
      if (initialSettings) {
        if (!initialScraperHealth) {
          if (isModalOpen || isAnyModalOpen()) {
            pendingModalRefreshRef.current = true;
          } else {
            void fetchRemoteScraperHealth(initialSettings);
          }
        }
        return;
      }
      if (isModalOpen || isAnyModalOpen()) {
        pendingModalRefreshRef.current = true;
        return;
      }
    }
    if (isModalOpen || isAnyModalOpen()) {
      pendingModalRefreshRef.current = true;
      return;
    }
    pendingModalRefreshRef.current = false;
    void fetchSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  useEffect(() => {
    const flushIfClosed = (anyOpen: boolean) => {
      if (!anyOpen && !isModalOpen && pendingModalRefreshRef.current) {
        pendingModalRefreshRef.current = false;
        void fetchSettings();
      }
    };
    if (!isModalOpen && !isAnyModalOpen() && pendingModalRefreshRef.current) {
      pendingModalRefreshRef.current = false;
      void fetchSettings();
    }
    return subscribeModalState(flushIfClosed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModalOpen]);

  if (!settings) return null;

  const scraperUsage = resolveScraperUsageSummary(scraperHealth);

  const allSources: QuotaSourceItem[] = [
    {
      key: 'serpapi',
      name: 'SerpAPI',
      enabled: settings.serpApiEnabled,
      paused: settings.serpApiPaused,
      pauseKey: 'serpApiPaused',
      used: settings.serpApiUsed,
      quota: settings.serpApiQuota,
      quotaMode: settings.serpApiQuotaMode || 'monthly',
      resetDate: settings.serpApiResetDate ?? null,
      isScraper: false,
    },
    {
      key: 'searchapi',
      name: 'SearchApi.io',
      enabled: settings.searchApiEnabled,
      paused: settings.searchApiPaused,
      pauseKey: 'searchApiPaused',
      used: settings.searchApiUsed,
      quota: settings.searchApiQuota,
      quotaMode: settings.searchApiQuotaMode || 'monthly',
      resetDate: settings.searchApiResetDate ?? null,
      isScraper: false,
    },
    {
      key: 'openfarescraper',
      name: 'OpenFareScraper',
      enabled: settings.openfareScraperEnabled,
      paused: settings.openfareScraperPaused,
      remotePaused: scraperHealth?.paused === true || scraperHealth?.state === 'paused',
      remoteState: scraperHealth?.state,
      remoteStatusReason: scraperHealth?.statusReason ?? null,
      remoteVersion: scraperHealth?.version ?? null,
      routingMode: scraperHealth?.routingMode,
      googleFailbackToKayak: scraperHealth?.googleFailbackToKayak,
      engines: scraperHealth?.engines,
      pauseKey: 'openfareScraperPaused',
      used: settings.openfareScraperUsed,
      quota: 0,
      hourlyUsed: scraperUsage?.hourlyUsed,
      hourlyLimit: scraperUsage?.hourlyLimit,
      dailyUsed: scraperUsage?.dailyUsed,
      dailyLimit: scraperUsage?.dailyLimit,
      queueDepth: scraperHealth?.queueDepth,
      healthLoading: isHealthLoading && scraperHealth === null,
      resetDate: null,
      isScraper: true,
    },
  ];

  const sources = allSources.filter(s => s.enabled === 1);

  const meteredSources = sources.filter(s => !s.isScraper && s.quota > 0);
  const selfHostedSources = sources.filter(s => s.isScraper);

  const isAllPaused =
    settings.globalPause === 1 ||
    (sources.length > 0 && sources.every(s => s.paused === 1));

  const toggleGlobalPause = async () => {
    const nextPauseState = isAllPaused ? 0 : 1;
    const patch = {
      globalPause: nextPauseState,
      serpApiPaused: nextPauseState,
      searchApiPaused: nextPauseState,
      openfareScraperPaused: nextPauseState,
    };

    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = await res.json();
      setSettings(updated);
      onSettingsChange?.(updated);
    } else {
      fetchSettings();
    }
  };

  const toggleSourcePause = async (pauseKey: QuotaPauseKey) => {
    const nextSourceState = settings[pauseKey] === 1 ? 0 : 1;
    const updatedDraft = {
      ...settings,
      [pauseKey]: nextSourceState,
    };

    const checkSources = [
      { enabled: updatedDraft.serpApiEnabled, paused: updatedDraft.serpApiPaused },
      { enabled: updatedDraft.searchApiEnabled, paused: updatedDraft.searchApiPaused },
      { enabled: updatedDraft.openfareScraperEnabled, paused: updatedDraft.openfareScraperPaused },
    ].filter(s => s.enabled === 1);

    const willAllBePaused = checkSources.length > 0 && checkSources.every(s => s.paused === 1);

    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        [pauseKey]: nextSourceState,
        globalPause: willAllBePaused ? 1 : 0,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setSettings(updated);
      onSettingsChange?.(updated);
    } else {
      fetchSettings();
    }
  };

  return (
    <div className="bg-gunmetal-card p-3.5 sm:p-5 rounded-lg shadow-sm border border-gunmetal-border mb-6 flex flex-col transition-colors">
      <QuotaRibbonHeader
        isCollapsed={isCollapsed}
        hasSources={sources.length > 0}
        isAllPaused={isAllPaused}
        meteredSources={meteredSources}
        selfHostedSources={selfHostedSources}
        onToggleGlobalPause={toggleGlobalPause}
        onToggleCollapse={handleToggleCollapse}
      />

      {sources.length === 0 ? (
        <div className="text-sm text-gunmetal-muted italic pt-3 mt-3 border-t border-gunmetal-border">
          No data sources are currently enabled in Settings.
        </div>
      ) : !isCollapsed ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sources.map((source, index) => (
            <QuotaSourceCard
              key={source.key}
              source={source}
              isLastOdd={sources.length % 2 !== 0 && index === sources.length - 1}
              onTogglePause={toggleSourcePause}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default memo(QuotaRibbon);