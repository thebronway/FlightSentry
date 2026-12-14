'use client';

import { Users, Sparkles } from 'lucide-react';
import { CabinClass, FareTier } from '@/types';
import SettingsSelect from '../settings/shared/SettingsSelect';

interface Props {
  passengers: number;
  carryOnBags: number;
  checkedBags: number;
  estimateStandardWithBag: boolean;
  cabinClass: CabinClass;
  fareTier: FareTier;
  onPassengersChange: (val: number) => void;
  onCarryOnBagsChange: (val: number) => void;
  onCheckedBagsChange: (val: number) => void;
  onEstimateStandardWithBagChange: (checked: boolean) => void;
}

export default function TravelersBaggageSection({
  passengers,
  carryOnBags,
  checkedBags,
  estimateStandardWithBag,
  cabinClass,
  fareTier,
  onPassengersChange,
  onCarryOnBagsChange,
  onCheckedBagsChange,
  onEstimateStandardWithBagChange,
}: Props) {
  const isStandardEconomy = cabinClass === 'economy' && fareTier === 'Standard';
  const isSupersededByCheckedBag = checkedBags >= 1;
  const isEstimationDisabled = !isStandardEconomy || isSupersededByCheckedBag;

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>Travelers &amp; Baggage</span>
        </label>
        <span className="text-[11px] text-gunmetal-muted">
          Fares are normalized per person; group totals display when tracking 2+ adults
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Adult Passengers
          </label>
          <SettingsSelect
            compactDesktop
            value={String(passengers)}
            onChange={(e) => onPassengersChange(parseInt(e.target.value, 10))}
          >
            {Array.from({ length: 9 }, (_, i) => i + 1).map((count) => (
              <option key={count} value={String(count)}>
                {count} {count === 1 ? 'Adult' : 'Adults'}
              </option>
            ))}
          </SettingsSelect>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Carry-On Bags (Per Person)
          </label>
          <SettingsSelect
            compactDesktop
            value={String(carryOnBags)}
            onChange={(e) => onCarryOnBagsChange(parseInt(e.target.value, 10))}
          >
            <option value="0">0 Carry-On</option>
            <option value="1">1 Carry-On</option>
          </SettingsSelect>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Checked Bags (Per Person)
          </label>
          <SettingsSelect
            compactDesktop
            value={String(checkedBags)}
            onChange={(e) => onCheckedBagsChange(parseInt(e.target.value, 10))}
          >
            <option value="0">0 Checked</option>
            <option value="1">1 Checked</option>
            <option value="2">2 Checked</option>
          </SettingsSelect>
        </div>
      </div>

      <div className="pt-3 border-t border-gunmetal-border/70">
        <label
          className={`min-h-[44px] sm:min-h-0 flex items-start gap-2.5 text-xs select-none ${
            isEstimationDisabled ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            disabled={isEstimationDisabled}
            checked={isEstimationDisabled ? false : estimateStandardWithBag}
            onChange={(e) => onEstimateStandardWithBagChange(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer disabled:cursor-not-allowed flex-shrink-0"
          />
          <div className="space-y-0.5">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span>Estimate Standard Fare with 1 Checked Bag When Filter Unavailable</span>
            </span>
            <span className="block text-[11px] text-gunmetal-muted leading-relaxed">
              {isSupersededByCheckedBag
                ? `Superseded — you explicitly selected ${checkedBags} checked ${checkedBags === 1 ? 'bag' : 'bags'} per person, so no extra proxy bag will be added.`
                : !isStandardEconomy
                ? 'Only applies when Cabin Class is Economy and Fare Restrictions is Standard (No Basic).'
                : 'Requests 1 checked bag as a Standard / Main Cabin proxy on international routes or KAYAK failback checks where native Basic Economy exclusion is unavailable.'}
            </span>
          </div>
        </label>
      </div>
    </div>
  );
}