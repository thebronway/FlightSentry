'use client';

import { Compass } from 'lucide-react';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import SettingsCard from '@/components/settings/shared/SettingsCard';
import QueryRoutingStrategyCard from '@/components/settings/datasources/QueryRoutingStrategyCard';
import SelfHostedScraperCard from '@/components/settings/datasources/SelfHostedScraperCard';
import MeteredProviderCard, { MeteredProviderKey } from '@/components/settings/datasources/MeteredProviderCard';
import { OnboardingStepProps } from '../types';

type ProviderKey = MeteredProviderKey | 'openfarescraper';

const PROVIDER_NAMES: Record<ProviderKey, string> = {
  serpapi: 'SerpAPI',
  searchapi: 'SearchApi.io',
  openfarescraper: 'OpenFareScraper',
};

interface DataSourcesStepProps extends OnboardingStepProps {
  initialScraperHealth?: ScraperHealthResponse | null;
  onScraperHealthUpdated?: (health: ScraperHealthResponse | null) => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

export default function DataSourcesStep({
  settings,
  onChange,
  initialScraperHealth = null,
  onScraperHealthUpdated,
  onNotify,
}: DataSourcesStepProps) {
  const allKeys: ProviderKey[] = ['serpapi', 'searchapi', 'openfarescraper'];
  const providerOrder = (settings.dataSourceStrategy || 'serpapi,searchapi,openfarescraper')
    .split(',')
    .map((s) => s.trim())
    .filter((k): k is ProviderKey => allKeys.includes(k as ProviderKey));
  allKeys.forEach((k) => {
    if (!providerOrder.includes(k)) providerOrder.push(k);
  });

  const moveProvider = (index: number, dir: -1 | 1) => {
    const next = [...providerOrder];
    const tmp = next[index];
    next[index] = next[index + dir];
    next[index + dir] = tmp;
    onChange({ ...settings, dataSourceStrategy: next.join(',') });
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-800/50 text-xs text-amber-200/90 leading-relaxed space-y-1">
        <p className="font-bold text-amber-100">How Automated Price Checks &amp; Quotas Work</p>
        <p>
          To pull live cash fares automatically, enable at least one provider below. Pairing <strong>OpenFareScraper</strong> with a metered API ensures uninterrupted tracking if the scraper enters cooldown or hits its hourly/daily limit. If you have no keys handy yet, skip this step: Manual Mode and Points/Miles tracking still work immediately.
        </p>
      </div>

      <QueryRoutingStrategyCard
        fallbackStrategyMode={settings.fallbackStrategyMode}
        onSelectStrategy={async (newMode) =>
          onChange({ ...settings, fallbackStrategyMode: newMode })
        }
      />

      <div className="space-y-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Flight Search Providers &amp; Priority Rank
          </h3>
          <p className="text-xs text-gunmetal-muted mt-0.5">
            Enable any combination of providers below and use the arrows to set their fallback rank.
          </p>
        </div>

        {providerOrder.map((key, index) => {
          if (key === 'openfarescraper') {
            return (
              <SelfHostedScraperCard
                key={key}
                providerName={PROVIDER_NAMES.openfarescraper}
                rankIndex={index}
                totalCount={providerOrder.length}
                isEnabled={settings.openfareScraperEnabled === 1}
                prioritizeFirst={settings.openfareScraperPrioritizeFirst !== 0}
                scraperUrl={settings.openfareScraperUrl || ''}
                scraperApiKey={settings.openfareScraperApiKey || ''}
                hasApiKey={Boolean(settings.hasOpenfareScraperApiKey)}
                initialHealth={initialScraperHealth}
                onHealthUpdated={onScraperHealthUpdated}
                onNotify={onNotify}
                onToggleEnabled={(checked) =>
                  onChange({ ...settings, openfareScraperEnabled: checked ? 1 : 0 })
                }
                onTogglePrioritizeFirst={(checked) =>
                  onChange({ ...settings, openfareScraperPrioritizeFirst: checked ? 1 : 0 })
                }
                onMove={(dir) => moveProvider(index, dir)}
                onUrlChange={(val) => onChange({ ...settings, openfareScraperUrl: val })}
                onUrlBlur={(val) => onChange({ ...settings, openfareScraperUrl: val })}
                onApiKeyChange={(val) => onChange({ ...settings, openfareScraperApiKey: val })}
                onApiKeyBlur={(val) => onChange({ ...settings, openfareScraperApiKey: val })}
                onApiKeyClear={() =>
                  onChange({ ...settings, openfareScraperApiKey: null, hasOpenfareScraperApiKey: false })
                }
              />
            );
          }

          const isSerp = key === 'serpapi';
          return (
            <MeteredProviderCard
              key={key}
              providerKey={key}
              providerName={PROVIDER_NAMES[key]}
              rankIndex={index}
              totalCount={providerOrder.length}
              isEnabled={isSerp ? settings.serpApiEnabled === 1 : settings.searchApiEnabled === 1}
              apiKey={isSerp ? settings.serpApiKey || '' : settings.searchApiKey || ''}
              hasApiKey={
                isSerp ? Boolean(settings.hasSerpApiKey) : Boolean(settings.hasSearchApiKey)
              }
              quotaMode={
                (isSerp
                  ? settings.serpApiQuotaMode || 'monthly'
                  : settings.searchApiQuotaMode || 'monthly') as 'monthly' | 'one-time'
              }
              monthlyQuota={isSerp ? settings.serpApiQuota : settings.searchApiQuota}
              resetDay={isSerp ? settings.serpApiResetDay ?? 1 : settings.searchApiResetDay ?? 1}
              nextResetDate={
                isSerp ? settings.serpApiResetDate || '' : settings.searchApiResetDate || ''
              }
              timezone={settings.timezone}
              usedCount={isSerp ? settings.serpApiUsed ?? 0 : settings.searchApiUsed ?? 0}
              onNotify={onNotify}
              onToggleEnabled={(checked) =>
                onChange(
                  isSerp
                    ? { ...settings, serpApiEnabled: checked ? 1 : 0 }
                    : { ...settings, searchApiEnabled: checked ? 1 : 0 }
                )
              }
              onMove={(dir) => moveProvider(index, dir)}
              onApiKeyChange={(val) =>
                onChange(
                  isSerp ? { ...settings, serpApiKey: val } : { ...settings, searchApiKey: val }
                )
              }
              onApiKeyBlur={(val) =>
                onChange(
                  isSerp ? { ...settings, serpApiKey: val } : { ...settings, searchApiKey: val }
                )
              }
              onApiKeyClear={() =>
                onChange(
                  isSerp
                    ? { ...settings, serpApiKey: null, hasSerpApiKey: false }
                    : { ...settings, searchApiKey: null, hasSearchApiKey: false }
                )
              }
              onQuotaModeChange={(mode) =>
                onChange(
                  isSerp
                    ? { ...settings, serpApiQuotaMode: mode }
                    : { ...settings, searchApiQuotaMode: mode }
                )
              }
              onQuotaChange={(val) =>
                onChange(
                  isSerp ? { ...settings, serpApiQuota: val } : { ...settings, searchApiQuota: val }
                )
              }
              onQuotaBlur={(val) =>
                onChange(
                  isSerp ? { ...settings, serpApiQuota: val } : { ...settings, searchApiQuota: val }
                )
              }
              onResetDayChange={(day, nextReset) =>
                onChange(
                  isSerp
                    ? { ...settings, serpApiResetDay: day, serpApiResetDate: nextReset }
                    : { ...settings, searchApiResetDay: day, searchApiResetDate: nextReset }
                )
              }
            />
          );
        })}
      </div>

      <SettingsCard className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
          <Compass className="w-4 h-4 text-emerald-400" />
          <span>Zero-Quota Route Auto-Detection</span>
        </div>
        <p className="text-xs text-gunmetal-muted leading-relaxed">
          Built-in and always active with zero API quota usage: whenever you type an airline code and flight number (e.g., <span className="font-mono text-slate-300">DL 452</span>), FlightSentry automatically resolves the scheduled origin and destination airports.
        </p>
      </SettingsCard>
    </div>
  );
}