'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Info } from 'lucide-react';
import { CapabilityProviderKey, CapabilitySummaryPill, PROVIDER_CAPABILITIES } from './providerCapabilities';

interface Props {
  providerKey: CapabilityProviderKey;
}

const PILL_CLASSES: Record<CapabilitySummaryPill['tone'], string> = {
  positive: 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50',
  warning: 'bg-amber-950/50 text-amber-300 border-amber-800/50',
  info: 'bg-sky-950/50 text-sky-300 border-sky-800/50',
};

export default function ProviderCapabilitiesFooter({ providerKey }: Props) {
  const [expanded, setExpanded] = useState(false);
  const profile = PROVIDER_CAPABILITIES[providerKey];

  return (
    <div className="border-t border-gunmetal-border/70 bg-gunmetal-card/40 rounded-b-lg">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-h-[44px] sm:min-h-[38px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-gunmetal-canvas/40 transition-colors cursor-pointer rounded-b-lg"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Info className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
            <span>Capabilities &amp; Limitations</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {profile.summaryPills.map((pill) => (
              <span
                key={pill.label}
                className={`px-2 py-0.5 rounded border text-[10px] sm:text-[11px] font-semibold ${PILL_CLASSES[pill.tone]}`}
              >
                {pill.label}
              </span>
            ))}
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gunmetal-muted ml-auto sm:ml-0 flex-shrink-0">
          <span>{expanded ? 'Hide' : 'Details'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-gunmetal-border/60 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span>Supported Capabilities</span>
            </h5>
            <ul className="space-y-2">
              {profile.supported.map((item) => (
                <li
                  key={item.title}
                  className="p-2.5 rounded-md bg-gunmetal-canvas/70 border border-gunmetal-border space-y-0.5"
                >
                  <span className="font-semibold text-slate-200 block">{item.title}</span>
                  <p className="text-[11px] text-gunmetal-muted leading-relaxed">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h5 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span>Limitations &amp; Trade-Offs</span>
            </h5>
            <ul className="space-y-2">
              {profile.limitations.map((item) => (
                <li
                  key={item.title}
                  className="p-2.5 rounded-md bg-amber-950/15 border border-amber-900/40 space-y-0.5"
                >
                  <span className="font-semibold text-amber-200 block">{item.title}</span>
                  <p className="text-[11px] text-gunmetal-muted leading-relaxed">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}