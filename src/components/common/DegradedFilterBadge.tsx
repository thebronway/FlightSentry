'use client';

import { AlertTriangle } from 'lucide-react';
import { DegradedFilterType } from '@/types';
import { DEGRADED_FILTER_META, parseDegradedFilters } from '@/utils/degradedFilters';
import Tooltip from './Tooltip';

interface Props {
  degradedFilters?: string | DegradedFilterType[] | null;
  size?: 'xs' | 'sm';
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export default function DegradedFilterBadge({
  degradedFilters,
  size = 'sm',
  align = 'left',
  className = '',
}: Props) {
  const filters = parseDegradedFilters(degradedFilters);
  if (filters.length === 0) return null;

  const isXs = size === 'xs';
  const primaryLabel =
    filters.length === 1
      ? DEGRADED_FILTER_META[filters[0]].shortLabel
      : `${filters.length} filters not applied`;

  const tooltipContent = (
    <div className="max-w-[280px] whitespace-normal text-left space-y-1.5 py-0.5 font-normal">
      <div className="font-bold text-amber-200 text-xs">
        Unapplied Search Filter{filters.length > 1 ? 's' : ''}
      </div>
      {filters.map((filterKey) => {
        const meta = DEGRADED_FILTER_META[filterKey];
        return (
          <div key={filterKey} className="space-y-0.5">
            <div className="font-semibold text-slate-100 text-[11px]">{meta.title}</div>
            <p className="text-[11px] text-slate-300 leading-relaxed">{meta.description}</p>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`.trim()}>
      <Tooltip content={tooltipContent} align={align}>
        <span
          tabIndex={0}
          className={`inline-flex items-center gap-1 rounded border font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60 cursor-help ${
            isXs ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'
          }`}
        >
          <AlertTriangle
            className={`${isXs ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-amber-400 flex-shrink-0`}
          />
          <span>{primaryLabel}</span>
        </span>
      </Tooltip>
    </div>
  );
}