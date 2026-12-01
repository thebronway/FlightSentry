'use client';

import { Plane, GitBranch } from 'lucide-react';

interface Props {
  value: 'nonstop' | 'layover';
  onChange: (next: 'nonstop' | 'layover') => void;
  ariaLabel?: string;
}

export default function ItineraryStructureToggle({
  value,
  onChange,
  ariaLabel = 'Itinerary structure',
}: Props) {
  const isLayover = value === 'layover';

  return (
    <div>
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-gunmetal-muted mb-1.5">
        Itinerary Structure
      </span>
      <div
        role="group"
        aria-label={ariaLabel}
        className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 rounded-lg bg-gunmetal-canvas border border-gunmetal-border"
      >
        <button
          type="button"
          onClick={() => onChange('nonstop')}
          className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            !isLayover
              ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
              : 'border border-transparent text-gunmetal-muted hover:text-slate-200'
          }`}
        >
          <Plane className={`w-3.5 h-3.5 ${!isLayover ? 'text-sky-400' : 'text-gunmetal-muted'}`} />
          <span>Nonstop / Direct Flight</span>
        </button>

        <button
          type="button"
          onClick={() => onChange('layover')}
          className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            isLayover
              ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
              : 'border border-transparent text-gunmetal-muted hover:text-slate-200'
          }`}
        >
          <GitBranch className={`w-3.5 h-3.5 ${isLayover ? 'text-sky-400' : 'text-gunmetal-muted'}`} />
          <span>Layover / Connecting</span>
        </button>
      </div>
    </div>
  );
}