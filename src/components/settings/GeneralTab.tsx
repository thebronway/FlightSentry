'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Settings, Flight, UpdateBannerStatus } from '@/types';
import { parsePointsCurrencies } from '@/utils/flightHelpers';
import SettingsIntroBanner from './shared/SettingsIntroBanner';
import SettingsCard from './shared/SettingsCard';
import DisplayCurrencyCard from './general/DisplayCurrencyCard';
import PointsCurrenciesCard from './general/PointsCurrenciesCard';
import DashboardBehaviorCard from './general/DashboardBehaviorCard';
import SystemTimezoneCard from './general/SystemTimezoneCard';
import AppVersionSupportCard from './general/AppVersionSupportCard';
import CurrencyWarningModal from './general/CurrencyWarningModal';

interface Props {
  settings: Settings;
  initialFlights?: Flight[];
  initialUpdateStatus?: UpdateBannerStatus | null;
  onChange: (settings: Settings) => void;
  onAutoSave?: (
    updatedSettings: Settings,
    statusKey: string,
    pillMessage?: string,
    toastMessage?: string
  ) => Promise<void>;
  onLaunchOnboarding?: () => void;
}

export default function GeneralTab({
  settings,
  initialFlights,
  initialUpdateStatus = null,
  onChange,
  onAutoSave,
  onLaunchOnboarding,
}: Props) {
  const [flights, setFlights] = useState<Flight[]>(initialFlights ?? []);
  const [pendingCurrency, setPendingCurrency] = useState<string | null>(null);
  const [showWarningModal, setShowWarningModal] = useState(false);

  const flightCount = flights.length;

  const pointsUsageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of flights) {
      if (f.currency) {
        counts[f.currency] = (counts[f.currency] || 0) + 1;
      }
    }
    return counts;
  }, [flights]);

  const pointsList: string[] = useMemo(
    () => parsePointsCurrencies(settings.pointsCurrencies),
    [settings.pointsCurrencies]
  );

  const handleAddPointsCurrency = async (nameToAdd: string) => {
    const trimmed = nameToAdd.trim();
    if (!trimmed) return;
    if (pointsList.some(p => p.toLowerCase() === trimmed.toLowerCase())) return;
    const updatedList = [...pointsList, trimmed];
    const updated = { ...settings, pointsCurrencies: JSON.stringify(updatedList) };
    onChange(updated);
    if (onAutoSave) {
      await onAutoSave(updated, 'general', undefined, `Added "${trimmed}" to points currencies`);
    }
  };

  const handleRemovePointsCurrency = async (nameToRemove: string) => {
    const updatedList = pointsList.filter(p => p !== nameToRemove);
    const updated = { ...settings, pointsCurrencies: JSON.stringify(updatedList) };
    onChange(updated);
    if (onAutoSave) {
      await onAutoSave(updated, 'general', undefined, `Removed "${nameToRemove}" from points currencies`);
    }
  };

  const timezone = settings.timezone || 'UTC';

  useEffect(() => {
    if (initialFlights !== undefined) return;
    fetch('/api/flights')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setFlights(data);
      })
      .catch(() => setFlights([]));
  }, [initialFlights]);

  const executeCurrencyChange = async (newCurrency: string) => {
    const updated = { ...settings, currency: newCurrency };
    onChange(updated);
    if (onAutoSave) {
      await onAutoSave(updated, 'general', undefined, `Display currency updated to ${newCurrency}`);
    }
  };

  const handleCurrencySelect = (newCurrency: string) => {
    if (newCurrency === (settings.currency || 'USD')) return;
    if (flightCount > 0) {
      setPendingCurrency(newCurrency);
      setShowWarningModal(true);
    } else {
      executeCurrencyChange(newCurrency);
    }
  };

  const handleConfirmModal = async () => {
    if (pendingCurrency) {
      await executeCurrencyChange(pendingCurrency);
      setPendingCurrency(null);
    }
    setShowWarningModal(false);
  };

  const handleCancelModal = () => {
    setPendingCurrency(null);
    setShowWarningModal(false);
  };

  const handleToggleGithubSync = async (enabled: boolean) => {
    const updated: Settings = { ...settings, githubSyncEnabled: enabled ? 1 : 0 };
    onChange(updated);
    if (onAutoSave) {
      await onAutoSave(
        updated,
        'general',
        undefined,
        enabled
          ? 'Automatic GitHub update & announcement checks enabled'
          : 'Automatic GitHub update & announcement checks disabled'
      );
    }
  };

  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Instance Preferences & System Environment"
        description="Manage application version details, update checks, configured timezone, display and points currencies, and the guided setup wizard."
      />

      <AppVersionSupportCard
        githubSyncEnabled={(settings.githubSyncEnabled ?? 1) === 1}
        initialUpdateStatus={initialUpdateStatus}
        onToggleGithubSync={handleToggleGithubSync}
      />

      <SystemTimezoneCard
        timezone={timezone}
        timeFormat={settings.timeFormat || '12h'}
        onChangeTimeFormat={async (nextFormat) => {
          if (nextFormat === (settings.timeFormat || '12h')) return;
          const updated = { ...settings, timeFormat: nextFormat };
          onChange(updated);
          if (onAutoSave) {
            await onAutoSave(
              updated,
              'general',
              undefined,
              `Time display format set to ${nextFormat === '24h' ? '24-Hour' : '12-Hour (AM/PM)'}`
            );
          }
        }}
      />

      <DisplayCurrencyCard
        currency={settings.currency || 'USD'}
        onSelectCurrency={handleCurrencySelect}
      />

      <PointsCurrenciesCard
        pointsList={pointsList}
        usageCounts={pointsUsageCounts}
        onAdd={handleAddPointsCurrency}
        onRemove={handleRemovePointsCurrency}
      />

      <DashboardBehaviorCard
        autoOpenHistoryOnAddAutomated={(settings.autoOpenHistoryOnAddAutomated ?? 1) === 1}
        autoOpenHistoryOnAddManual={(settings.autoOpenHistoryOnAddManual ?? 1) === 1}
        onToggleAutomated={async (enabled) => {
          const updated: Settings = { ...settings, autoOpenHistoryOnAddAutomated: enabled ? 1 : 0 };
          onChange(updated);
          if (onAutoSave) {
            await onAutoSave(
              updated,
              'general',
              undefined,
              enabled
                ? 'Auto-open Price History enabled for automated flights'
                : 'Auto-open Price History disabled for automated flights'
            );
          }
        }}
        onToggleManual={async (enabled) => {
          const updated: Settings = { ...settings, autoOpenHistoryOnAddManual: enabled ? 1 : 0 };
          onChange(updated);
          if (onAutoSave) {
            await onAutoSave(
              updated,
              'general',
              undefined,
              enabled
                ? 'Auto-open Price History enabled for manual & points flights'
                : 'Auto-open Price History disabled for manual & points flights'
            );
          }
        }}
      />

      <SettingsCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-sky-400" />
            <span>Instance Setup Wizard</span>
          </h3>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Walk through guided configuration for general preferences, data sources, scheduling cadences, search defaults, alerts, email scanning, and security.
          </p>
        </div>
        {onLaunchOnboarding ? (
          <button
            type="button"
            onClick={onLaunchOnboarding}
            className="self-start sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-sky-400" />
            <span>Launch Setup Wizard</span>
          </button>
        ) : (
          <Link
            href="/dashboard?wizard=welcome"
            className="self-start sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors"
          >
            <Compass className="w-4 h-4 text-sky-400" />
            <span>Launch Setup Wizard</span>
          </Link>
        )}
      </SettingsCard>

      <CurrencyWarningModal
        isOpen={showWarningModal}
        currentCurrency={settings.currency || 'USD'}
        pendingCurrency={pendingCurrency}
        flightCount={flightCount}
        onConfirm={handleConfirmModal}
        onCancel={handleCancelModal}
      />
    </div>
  );
}