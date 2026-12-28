'use client';

import { Compass, ShoppingBag } from 'lucide-react';

type TargetMode = 'booked' | 'flight_watch';

interface Props {
  value: TargetMode;
  onChange: (mode: TargetMode) => void;
}

const OPTIONS = [
  { mode: 'flight_watch' as const, label: 'Watch It', Icon: Compass, iconClass: 'text-sky-400' },
  { mode: 'booked' as const, label: 'I Bought It', Icon: ShoppingBag, iconClass: 'text-emerald-400' },
];

export default function ConvertModeSwitch({ value, onChange }: Props) {
  return (
    <div className="space-y-1.5">
      <div
        role="group"
        aria-label="Watch or book this flight"
        className="flex sm:inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border"
      >
        {OPTIONS.map(({ mode, label, Icon, iconClass }) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value === mode}
            onClick={() => onChange(mode)}
            className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[34px] px-4 py-1 rounded-md text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              value === mode
                ? 'bg-gunmetal-border border-slate-500 text-slate-100 shadow-sm'
                : 'border-transparent text-gunmetal-muted hover:text-slate-100'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${iconClass}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-gunmetal-muted">
        {value === 'flight_watch'
          ? 'Shows this flight’s price on the card. You can go back to watching the whole route until you book.'
          : 'Records what you paid and alerts you if the fare drops below it. Your price history is kept.'}
      </p>
    </div>
  );
}
