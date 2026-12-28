'use client';

import { Compass } from 'lucide-react';
import type { ScraperHealthResponse } from '@/services/providers/openFareScraper';
import SettingsCard from '@/components/settings/shared/SettingsCard';
import BackupOptionsCard from '@/components/settings/datasources/BackupOptionsCard';
import SelfHostedScraperCard from '@/components/settings/datasources/SelfHostedScraperCard';
import MeteredProviderCard, { MeteredProviderKey } from '@/components/settings/datasources/MeteredProviderCard';
import { OnboardingStepProps } from '../types';

type ProviderKey = MeteredProviderKey | 'openfarescraper';

const PROVIDER_NAMES: Record<ProviderKey, string> = {
  serpapi: 'SerpAPI',
  searchapi: 'SearchApi.io',
  openfarescraper: 'OpenFareScraper',
};

const BACKUP_KEYS: readonly MeteredProviderKey[] = ['serpapi', 'searchapi'];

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
  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-800/50 text-xs text-amber-200/90 leading-relaxed space-y-1">
        <p className="font-bold text-amber-100">How Automated Price Checks &amp; Quotas Work</p>
        <p>
          To check prices automatically, set up at least one source below. <strong>OpenFareScraper</strong> is the main source, and SerpAPI or SearchApi.io can take over when it is unavailable. If you have no keys yet, skip this step: Manual Mode and Points/Miles tracking work without them.
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Main Source
          </h3>
          <p className="text-xs text-gunmetal-muted mt-0.5">
            OpenFareScraper is free, runs on your own server, and is always used first.
          </p>
        </div>

        <SelfHostedScraperCard
          providerName={PROVIDER_NAMES.openfarescraper}
          isEnabled={settings.openfareScraperEnabled === 1}
          scraperUrl={settings.openfareScraperUrl || ''}
          scraperApiKey={settings.openfareScraperApiKey || ''}
          hasApiKey={Boolean(settings.hasOpenfareScraperApiKey)}
          initialHealth={initialScraperHealth}
          onHealthUpdated={onScraperHealthUpdated}
          onNotify={onNotify}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, openfareScraperEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) => onChange({ ...settings, openfareScraperUrl: val })}
          onUrlBlur={(val) => onChange({ ...settings, openfareScraperUrl: val })}
          onApiKeyChange={(val) => onChange({ ...settings, openfareScraperApiKey: val })}
          onApiKeyBlur={(val) => onChange({ ...settings, openfareScraperApiKey: val })}
          onApiKeyClear={() =>
            onChange({ ...settings, openfareScraperApiKey: null, hasOpenfareScraperApiKey: false })
          }
        />
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Backups</h3>
          <p className="text-xs text-gunmetal-muted mt-0.5">
            Used only when OpenFareScraper is not set up, paused, at a limit, or fails. If both are enabled, the one with the most credits left goes first. When checked bags are required, SearchApi.io goes first.
          </p>
        </div>

        {BACKUP_KEYS.map((key) => {
          const isSerp = key === 'serpapi';
          return (
            <MeteredProviderCard
              key={key}
              providerKey={key}
              providerName={PROVIDER_NAMES[key]}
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

        <BackupOptionsCard
          meteredFlexMultiCreditEnabled={settings.meteredFlexMultiCreditEnabled === 1}
          onToggleMeteredFlexMultiCredit={(enabled) =>
            onChange({ ...settings, meteredFlexMultiCreditEnabled: enabled ? 1 : 0 })
          }
        />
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