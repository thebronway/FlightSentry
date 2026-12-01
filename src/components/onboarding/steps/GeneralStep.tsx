'use client';

import { useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import SettingsCard from '@/components/settings/shared/SettingsCard';
import SystemTimezoneCard from '@/components/settings/general/SystemTimezoneCard';
import DisplayCurrencyCard from '@/components/settings/general/DisplayCurrencyCard';
import PointsCurrenciesCard from '@/components/settings/general/PointsCurrenciesCard';
import { setActiveCurrency } from '@/utils/format';
import { OnboardingStepProps } from '../types';

export default function GeneralStep({ settings, onChange }: OnboardingStepProps) {
  const pointsList: string[] = useMemo(() => {
    if (!settings.pointsCurrencies) return [];
    try {
      const parsed =
        typeof settings.pointsCurrencies === 'string'
          ? JSON.parse(settings.pointsCurrencies)
          : settings.pointsCurrencies;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [settings.pointsCurrencies]);

  const handleAddPointsCurrency = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (pointsList.some((p) => p.toLowerCase() === trimmed.toLowerCase())) return;
    onChange({
      ...settings,
      pointsCurrencies: JSON.stringify([...pointsList, trimmed]),
    });
  };

  const handleRemovePointsCurrency = async (name: string) => {
    onChange({
      ...settings,
      pointsCurrencies: JSON.stringify(pointsList.filter((p) => p !== name)),
    });
  };

  return (
    <div className="space-y-4">
      <SettingsCard className="space-y-2">
        <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={(settings.githubSyncEnabled ?? 1) === 1}
            onChange={(e) =>
              onChange({ ...settings, githubSyncEnabled: e.target.checked ? 1 : 0 })
            }
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
          />
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-purple-400" />
              <span>Automatic GitHub Update &amp; Announcement Checks</span>
            </span>
            <p className="text-xs text-gunmetal-muted leading-relaxed">
              Checks GitHub once every 24 hours for new FlightSentry releases and important notices, with silent offline fallback if your instance is air-gapped.
            </p>
          </div>
        </label>
      </SettingsCard>

      <SystemTimezoneCard
        timezone={settings.timezone || 'UTC'}
        timeFormat={settings.timeFormat || '12h'}
        onChangeTimeFormat={(nextFormat) => onChange({ ...settings, timeFormat: nextFormat })}
      />

      <DisplayCurrencyCard
        currency={settings.currency || 'USD'}
        onSelectCurrency={(next) => {
          setActiveCurrency(next);
          onChange({ ...settings, currency: next });
        }}
      />

      <PointsCurrenciesCard
        pointsList={pointsList}
        onAdd={handleAddPointsCurrency}
        onRemove={handleRemovePointsCurrency}
      />
    </div>
  );
}