'use client';

import { ScraperEngine } from '@/types';
import { formatScraperEngineLabel } from '@/utils/scraperEngine';
import GoogleIcon from './GoogleIcon';
import KayakIcon from './KayakIcon';
import Tooltip from './Tooltip';

interface ScraperEngineTagProps {
  engine?: ScraperEngine | null;
  size?: 'xs' | 'sm';
  align?: 'left' | 'center' | 'right';
  failbackUsed?: boolean;
  failbackReasons?: string[];
  className?: string;
}

export default function ScraperEngineTag({
  engine,
  size = 'xs',
  align = 'left',
  failbackUsed = false,
  failbackReasons,
  className = '',
}: ScraperEngineTagProps) {
  if (!engine) return null;

  const label = formatScraperEngineLabel(engine);
  if (!label) return null;

  const isXs = size === 'xs';
  const sizeClass = isXs
    ? 'px-1.5 py-0.5 text-[10px] gap-1'
    : 'px-2 py-0.5 text-xs gap-1.5';
  const iconClass = isXs ? 'w-2.5 h-2.5' : 'w-3 h-3';

  const toneClass =
    engine === 'google'
      ? 'bg-sky-950/50 text-sky-300 border-sky-800/60'
      : engine === 'kayak'
      ? 'bg-amber-950/50 text-amber-300 border-amber-800/60'
      : 'bg-gunmetal-canvas text-slate-200 border-gunmetal-border';

  const engineFullName =
    engine === 'google'
      ? 'Google Flights'
      : engine === 'kayak'
      ? 'KAYAK'
      : 'Google Flights & KAYAK';

  const tooltipContent = (
    <div className="max-w-[260px] whitespace-normal text-left space-y-1 py-0.5 font-normal">
      <div className="font-bold text-slate-100 text-xs">
        OpenFareScraper Engine: {engineFullName}
      </div>
      <p className="text-[11px] text-slate-300 leading-relaxed">
        {failbackUsed
          ? 'Served via automatic engine failback on OpenFareScraper.'
          : `Fares supplied by OpenFareScraper using ${engineFullName}.`}
      </p>
      {failbackReasons && failbackReasons.length > 0 && (
        <p className="text-[11px] text-amber-300 leading-relaxed">
          Failback reason: {failbackReasons.join('; ')}
        </p>
      )}
    </div>
  );

  return (
    <Tooltip content={tooltipContent} align={align} className={className}>
      <span
        tabIndex={0}
        className={`inline-flex items-center rounded border font-semibold whitespace-nowrap cursor-help ${sizeClass} ${toneClass}`}
      >
        {engine === 'google' && (
          <GoogleIcon className={`${iconClass} text-[#4285F4] flex-shrink-0`} />
        )}
        {engine === 'kayak' && (
          <KayakIcon className={`${iconClass} text-[#FF690F] flex-shrink-0`} />
        )}
        {engine === 'both' && (
          <span className="inline-flex items-center gap-0.5 flex-shrink-0">
            <GoogleIcon className={`${iconClass} text-[#4285F4]`} />
            <KayakIcon className={`${iconClass} text-[#FF690F]`} />
          </span>
        )}
        <span>{label}</span>
        {failbackUsed && (
          <span className="text-[9px] uppercase font-mono opacity-85">(failback)</span>
        )}
      </span>
    </Tooltip>
  );
}