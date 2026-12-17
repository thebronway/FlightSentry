'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, ShoppingBag, RotateCcw, Pencil, Pause, Play, Compass, PlaneTakeoff, Plus } from 'lucide-react';
import GoogleIcon from '../common/GoogleIcon';
import KayakIcon from '../common/KayakIcon';

interface HistoryActionsMenuProps {
  canRunLiveCheck: boolean;
  isPaused: boolean;
  isPast: boolean;
  isPurchased: boolean;
  isFlightNumMode: boolean;
  isManualOrPoints: boolean;
  isActionBusy?: boolean;
  isRevertingRoute?: boolean;
  googleFlightsUrl: string;
  kayakFlightsUrl: string;
  onCheckNow?: () => void;
  onConvertToBooked?: () => void;
  onOpenRebook?: () => void;
  onEdit?: () => void;
  onTogglePause?: () => void;
  onWatchSpecificFlight?: () => void;
  onRevertToRouteWatch?: () => void;
  onOpenManualEntry?: () => void;
}

export default function HistoryActionsMenu({
  canRunLiveCheck,
  isPaused,
  isPast,
  isPurchased,
  isFlightNumMode,
  isManualOrPoints,
  isActionBusy = false,
  isRevertingRoute = false,
  googleFlightsUrl,
  kayakFlightsUrl,
  onCheckNow,
  onConvertToBooked,
  onOpenRebook,
  onEdit,
  onTogglePause,
  onWatchSpecificFlight,
  onRevertToRouteWatch,
  onOpenManualEntry,
}: HistoryActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const showCheckNow = Boolean(onCheckNow && canRunLiveCheck);
  const showConvert = Boolean(onConvertToBooked && !isPurchased && !isPast);
  const showRebook = Boolean(onOpenRebook && isPurchased);
  const hasPrimaryGroup = showCheckNow || showConvert || showRebook;

  const showEdit = Boolean(onEdit);
  const showPause = Boolean(onTogglePause && !isPast && !isManualOrPoints);
  const showWatchFlight = Boolean(
    onWatchSpecificFlight && !isPurchased && !isPast && !isFlightNumMode && !isManualOrPoints
  );
  const showRevertRoute = Boolean(
    onRevertToRouteWatch && !isPurchased && !isPast && isFlightNumMode && !isManualOrPoints
  );
  const showManualEntry = Boolean(onOpenManualEntry);
  const hasManageGroup =
    showEdit || showPause || showWatchFlight || showRevertRoute || showManualEntry;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const itemClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-slate-200 hover:text-white hover:bg-gunmetal-canvas flex items-center gap-2.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

  return (
    <div ref={containerRef} className="relative md:hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Flight actions"
        className={`min-h-[44px] px-3 py-2 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
          open
            ? 'bg-gunmetal-border border-slate-500 text-white'
            : 'bg-gunmetal-canvas hover:bg-gunmetal-border border-gunmetal-border text-slate-200 hover:text-white'
        }`}
      >
        <span>Actions</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-gunmetal-muted transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Flight actions"
          className="absolute right-0 mt-1.5 w-60 rounded-xl bg-gunmetal-card border border-slate-600/80 shadow-2xl shadow-black/80 py-1.5 z-40"
        >
          {/* Group 1: Primary Workflow Actions */}
          {showCheckNow && (
            <button
              type="button"
              role="menuitem"
              disabled={isActionBusy}
              onClick={() => {
                setOpen(false);
                onCheckNow?.();
              }}
              className={itemClass}
            >
              <RefreshCw
                className={`w-4 h-4 text-sky-400 flex-shrink-0 ${isActionBusy ? 'animate-spin' : ''}`}
              />
              <span>{isActionBusy ? 'Checking Live Price...' : 'Check Now'}</span>
            </button>
          )}

          {showConvert && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onConvertToBooked?.();
              }}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-300 hover:text-emerald-100 hover:bg-emerald-950/50 flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>Convert to Booked</span>
            </button>
          )}

          {showRebook && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenRebook?.();
              }}
              className={itemClass}
            >
              <RotateCcw className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>Log Rebook</span>
            </button>
          )}

          {hasPrimaryGroup && <div className="my-1 border-t border-gunmetal-border/80" />}

          {/* Group 2: External Verification Links */}
          <a
            href={googleFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-slate-200 hover:text-[#4285F4] hover:bg-[#4285F4]/10 flex items-center gap-2.5 transition-colors"
          >
            <GoogleIcon className="w-4 h-4 text-[#4285F4] flex-shrink-0" />
            <span>Verify on Google Flights</span>
          </a>

          <a
            href={kayakFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-semibold text-slate-200 hover:text-[#FF690F] hover:bg-[#FF690F]/10 flex items-center gap-2.5 transition-colors"
          >
            <KayakIcon className="w-4 h-4 text-[#FF690F] flex-shrink-0" />
            <span>Verify on KAYAK</span>
          </a>

          {hasManageGroup && <div className="my-1 border-t border-gunmetal-border/80" />}

          {/* Group 3: Management & Manual Logging */}
          {showEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onEdit?.();
              }}
              className={itemClass}
            >
              <Pencil className="w-4 h-4 text-purple-400 flex-shrink-0" />
              <span>Edit Flight</span>
            </button>
          )}

          {showPause && (
            <button
              type="button"
              role="menuitem"
              disabled={isActionBusy}
              onClick={() => {
                setOpen(false);
                onTogglePause?.();
              }}
              className={itemClass}
            >
              {isPaused ? (
                <Play className="w-4 h-4 text-amber-400 flex-shrink-0" />
              ) : (
                <Pause className="w-4 h-4 text-amber-400 flex-shrink-0" />
              )}
              <span>{isPaused ? 'Resume Checks' : 'Pause Checks'}</span>
            </button>
          )}

          {showWatchFlight && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onWatchSpecificFlight?.();
              }}
              className={itemClass}
            >
              <Compass className="w-4 h-4 text-sky-400 flex-shrink-0" />
              <span>Watch Specific Flight</span>
            </button>
          )}

          {showRevertRoute && (
            <button
              type="button"
              role="menuitem"
              disabled={isRevertingRoute || isActionBusy}
              onClick={() => {
                setOpen(false);
                onRevertToRouteWatch?.();
              }}
              className={itemClass}
            >
              <PlaneTakeoff className="w-4 h-4 text-sky-400 flex-shrink-0" />
              <span>{isRevertingRoute ? 'Reverting...' : 'Revert to Route Watch'}</span>
            </button>
          )}

          {showManualEntry && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenManualEntry?.();
              }}
              className={itemClass}
            >
              <Plus className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>Log Manual Entry</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}