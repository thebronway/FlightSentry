'use client';

import React, { useState, useRef, useCallback } from 'react';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  position?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  className?: string;
  disabled?: boolean;
}

function findVerticalClipBoundary(startEl: HTMLElement): HTMLElement | null {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return null;
  }
  let current = startEl.parentElement;
  while (current && current !== document.body && current !== document.documentElement) {
    const overflowY = window.getComputedStyle(current).overflowY;
    if (
      overflowY === 'auto' ||
      overflowY === 'scroll' ||
      overflowY === 'hidden' ||
      overflowY === 'clip'
    ) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

export default function Tooltip({
  content,
  children,
  position = 'top',
  align = 'center',
  className = '',
  disabled = false,
}: TooltipProps) {
  const [shiftState, setShiftState] = useState<{
    shiftX: number;
    arrowShift: number;
    resolvedPosition: 'top' | 'bottom';
  }>({ shiftX: 0, arrowShift: 0, resolvedPosition: position });
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const handleMouseEnter = useCallback(() => {
    if (!containerRef.current || !tooltipRef.current) return;

    const triggerRect = containerRef.current.getBoundingClientRect();
    const tooltipWidth = tooltipRef.current.offsetWidth;
    const tooltipHeight = tooltipRef.current.offsetHeight;
    if (tooltipWidth === 0) return;

    // Horizontal boundary: keep tooltip neatly aligned within its enclosing card, table, form, or viewport
    const horizontalBoundaryEl =
      containerRef.current.closest('form, .group\\/card, table, .bg-gunmetal-card') || document.body;
    const horizontalRect = horizontalBoundaryEl.getBoundingClientRect();

    const padding = 8;
    const triggerCenter = triggerRect.left + triggerRect.width / 2;
    const baseOffset =
      align === 'left'
        ? tooltipWidth / 2 - triggerRect.width / 2
        : align === 'right'
        ? triggerRect.width / 2 - tooltipWidth / 2
        : 0;

    const idealLeft = triggerCenter + baseOffset - tooltipWidth / 2;
    const idealRight = idealLeft + tooltipWidth;

    const minLeft = Math.max(horizontalRect.left + padding, padding);
    const maxRight = Math.min(horizontalRect.right - padding, window.innerWidth - padding);

    let clampShift = 0;
    if (idealLeft < minLeft) {
      clampShift = minLeft - idealLeft;
    } else if (idealRight > maxRight) {
      clampShift = maxRight - idealRight;
    }

    const totalShift = baseOffset + clampShift;

    // Vertical boundary: only flip when an actual scroll/overflow container or the viewport would clip it
    const verticalClipEl = findVerticalClipBoundary(containerRef.current);
    const verticalClipRect = verticalClipEl ? verticalClipEl.getBoundingClientRect() : null;
    const minTop = verticalClipRect ? Math.max(verticalClipRect.top + padding, padding) : padding;
    const maxBottom = verticalClipRect
      ? Math.min(verticalClipRect.bottom - padding, window.innerHeight - padding)
      : window.innerHeight - padding;

    let resolvedPosition = position;
    if (position === 'top' && triggerRect.top - tooltipHeight - 6 < minTop) {
      resolvedPosition = 'bottom';
    } else if (position === 'bottom' && triggerRect.bottom + tooltipHeight + 6 > maxBottom) {
      resolvedPosition = 'top';
    }

    const maxArrowOffset = Math.max(0, tooltipWidth / 2 - 12);
    const arrow = Math.max(-maxArrowOffset, Math.min(maxArrowOffset, -totalShift));

    setShiftState({ shiftX: totalShift, arrowShift: arrow, resolvedPosition });
  }, [position, align]);

  if (!content || disabled) {
    return <>{children}</>;
  }

  const effectivePosition = shiftState.resolvedPosition;
  const positionContainerClasses =
    effectivePosition === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      className={`relative inline-flex group/tooltip hover:z-50 ${className}`}
    >
      {children}
      <div
        ref={tooltipRef}
        role="tooltip"
        style={{
          left: '50%',
          transform: `translateX(calc(-50% + ${shiftState.shiftX}px))`,
        }}
        className={`pointer-events-none w-max max-w-[calc(100vw-24px)] absolute ${positionContainerClasses} opacity-0 group-hover/tooltip:opacity-100 group-focus-within/tooltip:opacity-100 transition-opacity duration-150 ease-out z-50 flex flex-col items-center`}
      >
        {effectivePosition === 'bottom' && (
          <div
            style={{ transform: `translateX(${shiftState.arrowShift}px) rotate(45deg)` }}
            className="w-1.5 h-1.5 bg-gunmetal-card border-l border-t border-slate-600 -mb-1 flex-shrink-0"
          />
        )}
        <div className="bg-gunmetal-card/95 text-slate-100 text-[11px] font-sans font-semibold px-2.5 py-1 rounded shadow-2xl border border-slate-600 whitespace-nowrap backdrop-blur-sm">
          {content}
        </div>
        {effectivePosition === 'top' && (
          <div
            style={{ transform: `translateX(${shiftState.arrowShift}px) rotate(45deg)` }}
            className="w-1.5 h-1.5 bg-gunmetal-card border-r border-b border-slate-600 -mt-1 flex-shrink-0"
          />
        )}
      </div>
    </div>
  );
}