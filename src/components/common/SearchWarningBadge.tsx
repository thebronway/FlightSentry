'use client';

import { AlertTriangle } from 'lucide-react';
import { normalizeSearchWarnings, SEARCH_WARNING_META } from '@/utils/searchWarnings';
import Tooltip from './Tooltip';

interface Props {
  searchWarnings?: string | null;
  size?: 'xs' | 'sm';
  align?: 'left' | 'center' | 'right';
}

/** Says when a check may have missed some prices, and what to do about it. */
export default function SearchWarningBadge({ searchWarnings, size = 'sm', align = 'left' }: Props) {
  const warnings = normalizeSearchWarnings(searchWarnings);
  if (warnings.length === 0) return null;
  const isXs = size === 'xs';

  return (
    <>
      {warnings.map((code) => (
        <Tooltip
          key={code}
          align={align}
          content={
            <div className="max-w-[280px] whitespace-normal text-left py-0.5 font-normal text-[11px] text-slate-300 leading-relaxed">
              {SEARCH_WARNING_META[code].description}
            </div>
          }
        >
          <span
            tabIndex={0}
            className={`inline-flex items-center gap-1 rounded border font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60 cursor-help ${
              isXs ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'
            }`}
          >
            <AlertTriangle className={`${isXs ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-amber-400 flex-shrink-0`} />
            <span>{SEARCH_WARNING_META[code].shortLabel}</span>
          </span>
        </Tooltip>
      ))}
    </>
  );
}
