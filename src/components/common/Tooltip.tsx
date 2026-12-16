'use client';

import React, { useState, useRef, useCallback, useLayoutEffect, useEffect } from 'react';
import { createPortal } from 'react-dom';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  position?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  className?: string;
  disabled?: boolean;
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function Tooltip({
  content,
  children,
  position = 'top',
  align = 'center',
  className = '',
  disabled = false,
}: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    arrowLeft: number;
    resolvedPosition: 'top' | 'bottom';
    ready: boolean;
  }>({
    left: 0,
    top: 0,
    arrowLeft: 16,
    resolvedPosition: position,
    ready: false,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const triggerEl = containerRef.current;
    const tooltipEl = tooltipRef.current;
    if (!triggerEl || !tooltipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();
    const tooltipWidth = tooltipRect.width;
    const tooltipHeight = tooltipRect.height;
    if (tooltipWidth === 0 || tooltipHeight === 0) return;

    const padding = 8;
    const gap = 6;
    const triggerCenter = triggerRect.left + triggerRect.width / 2;

    const idealLeft =
      align === 'left'
        ? triggerRect.left
        : align === 'right'
        ? triggerRect.right - tooltipWidth
        : triggerCenter - tooltipWidth / 2;

    const maxLeft = Math.max(padding, window.innerWidth - tooltipWidth - padding);
    const clampedLeft = Math.max(padding, Math.min(maxLeft, idealLeft));

    const spaceAbove = triggerRect.top - padding;
    const spaceBelow = window.innerHeight - triggerRect.bottom - padding;

    let resolvedPosition = position;
    if (position === 'top' && spaceAbove < tooltipHeight + gap && spaceBelow > spaceAbove) {
      resolvedPosition = 'bottom';
    } else if (
      position === 'bottom' &&
      spaceBelow < tooltipHeight + gap &&
      spaceAbove > spaceBelow
    ) {
      resolvedPosition = 'top';
    }

    const rawTop =
      resolvedPosition === 'top'
        ? triggerRect.top - tooltipHeight - gap
        : triggerRect.bottom + gap;
    const maxTop = Math.max(padding, window.innerHeight - tooltipHeight - padding);
    const clampedTop = Math.max(padding, Math.min(maxTop, rawTop));

    const arrowLeft = Math.max(
      12,
      Math.min(tooltipWidth - 12, triggerCenter - clampedLeft)
    );

    setCoords({
      left: clampedLeft,
      top: clampedTop,
      arrowLeft,
      resolvedPosition,
      ready: true,
    });
  }, [position, align]);

  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition, content]);

  useEffect(() => {
    if (!isOpen) return;
    const handleScrollOrResize = () => {
      setIsOpen(false);
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen]);

  const handleOpen = useCallback(() => {
    setCoords((prev) => ({ ...prev, ready: false }));
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  if (!content || disabled) {
    return <>{children}</>;
  }

  const effectivePosition = coords.resolvedPosition;

  return (
    <>
      <div
        ref={containerRef}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
        className={`relative inline-flex ${className}`.trim()}
      >
        {children}
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              visibility: coords.ready ? 'visible' : 'hidden',
            }}
            className="fixed pointer-events-none w-max max-w-[calc(100vw-24px)] z-[80]"
          >
            {effectivePosition === 'bottom' && (
              <div
                style={{ left: `${coords.arrowLeft - 3}px` }}
                className="absolute -top-[3px] w-1.5 h-1.5 bg-gunmetal-card border-l border-t border-slate-600 rotate-45"
              />
            )}
            <div className="bg-gunmetal-card text-slate-100 text-[11px] font-sans font-semibold px-2.5 py-1 rounded shadow-2xl border border-slate-600 whitespace-nowrap">
              {content}
            </div>
            {effectivePosition === 'top' && (
              <div
                style={{ left: `${coords.arrowLeft - 3}px` }}
                className="absolute -bottom-[3px] w-1.5 h-1.5 bg-gunmetal-card border-r border-b border-slate-600 rotate-45"
              />
            )}
          </div>,
          document.body
        )}
    </>
  );
}