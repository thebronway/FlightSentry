'use client';

import React from 'react';
import { getAirlineTheme } from '@/utils/airlineThemes';
import Tooltip from './Tooltip';

interface AirlineBadgeProps {
  code: string;
  flightNumber?: string | null;
  size?: 'xs' | 'sm' | 'md';
  showFlightNumber?: boolean;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export default function AirlineBadge({
  code,
  flightNumber,
  size = 'sm',
  showFlightNumber = true,
  align = 'center',
  className = '',
}: AirlineBadgeProps) {
  const theme = getAirlineTheme(code);
  const displayCode = theme.code;
  const label = showFlightNumber && flightNumber ? `${displayCode} ${flightNumber}` : displayCode;

  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[10px]',
    sm: 'px-2 py-0.5 text-[11px]',
    md: 'px-2.5 py-1 text-xs',
  }[size];

  const dotSizes = {
    xs: 'w-1.5 h-1.5',
    sm: 'w-2 h-2',
    md: 'w-2.5 h-2.5',
  }[size];

  return (
    <Tooltip
      align={align}
      className={className}
      content={
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: theme.color }}
          />
          <span>{theme.name}</span>
        </span>
      }
    >
      <span
        className={`inline-flex items-center gap-1.5 rounded font-bold font-mono border bg-gunmetal-canvas text-slate-200 border-gunmetal-border shadow-sm cursor-pointer transition-colors hover:border-slate-500 hover:text-white ${sizeClasses}`}
      >
        <span
          className={`${dotSizes} rounded-full flex-shrink-0`}
          style={{ backgroundColor: theme.color }}
        />
        <span>{label}</span>
      </span>
    </Tooltip>
  );
}