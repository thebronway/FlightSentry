'use client';

import { Users, Sparkles } from 'lucide-react';
import SettingsCard from '../shared/SettingsCard';
import SettingsSelect from '../shared/SettingsSelect';

interface Props {
  passengers: number;
  carryOnBags: number;
  checkedBags: number;
  estimateStandardWithBag: boolean;
  onPassengersChange: (val: number) => Promise<void>;
  onCarryOnBagsChange: (val: number) => Promise<void>;
  onCheckedBagsChange: (val: number) => Promise<void>;
  onEstimateStandardWithBagToggle: (checked: boolean) => Promise<void>;
}

export default function TravelersBaggageDefaultsCard({
  passengers,
  carryOnBags,
  checkedBags,
  estimateStandardWithBag,
  onPassengersChange,
  onCarryOnBagsChange,
  onCheckedBagsChange,
  onEstimateStandardWithBagToggle,
}: Props) {
  const isSupersededByCheckedBag = checkedBags >= 1;

  return (
    <SettingsCard className="space-y-4">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 text-slate-400" />
        <span>Travelers &amp; Baggage (Defaults)</span>
      </h4>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Default Adult Passengers
          </label>
          <SettingsSelect
            value={String(passengers)}
            onChange={(e) => void onPassengersChange(parseInt(e.target.value, 10))}
          >
            {Array.from({ length: 9 }, (_, i) => i + 1).map((count) => (
              <option key={count} value={String(count)}>
                {count} {count === 1 ? 'Adult' : 'Adults'}
              </option>
            ))}
          </SettingsSelect>
          <p className="text-[11px] text-gunmetal-muted mt-1">
            Queries seat-bucket availability for your group size (fares stay normalized per person).
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Default Carry-On Bags
          </label>
          <SettingsSelect
            value={String(carryOnBags)}
            onChange={(e) => void onCarryOnBagsChange(parseInt(e.target.value, 10))}
          >
            <option value="0">0 Carry-On Bags</option>
            <option value="1">1 Carry-On Bag (per person)</option>
          </SettingsSelect>
          <p className="text-[11px] text-gunmetal-muted mt-1">
            Includes overhead-bin carry-on fees per passenger across supported providers.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Default Checked Bags
          </label>
          <SettingsSelect
            value={String(checkedBags)}
            onChange={(e) => void onCheckedBagsChange(parseInt(e.target.value, 10))}
          >
            <option value="0">0 Checked Bags</option>
            <option value="1">1 Checked Bag (per person)</option>
            <option value="2">2 Checked Bags (per person)</option>
          </SettingsSelect>
          <p className="text-[11px] text-gunmetal-muted mt-1">
            Prioritizes checked-bag-capable providers (OpenFareScraper &amp; SearchApi.io) before SerpAPI.
          </p>
        </div>
      </div>

      <div className="pt-3 border-t border-gunmetal-border/70">
        <label
          className={`min-h-[44px] p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border flex items-center justify-between gap-3 select-none ${
            isSupersededByCheckedBag ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span>Estimate Standard Fare with 1 Checked Bag When Filter Unavailable</span>
            </span>
            <span className="text-[11px] text-gunmetal-muted block leading-relaxed">
              {isSupersededByCheckedBag
                ? `Superseded — default checked bags is already set to ${checkedBags} per person, so no extra proxy bag will be added.`
                : 'When native "Exclude Basic Economy" filtering is unavailable (international routes or KAYAK failback), automatically requests 1 checked bag as a best-estimate proxy for Standard / Main Cabin pricing.'}
            </span>
          </div>
          <input
            type="checkbox"
            disabled={isSupersededByCheckedBag}
            checked={isSupersededByCheckedBag ? false : estimateStandardWithBag}
            onChange={(e) => void onEstimateStandardWithBagToggle(e.target.checked)}
            className="w-5 h-5 sm:w-4 sm:h-4 accent-slate-500 rounded cursor-pointer disabled:cursor-not-allowed flex-shrink-0"
          />
        </label>
      </div>
    </SettingsCard>
  );
}