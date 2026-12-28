'use client';

import { useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import type { HandledInboxItem } from '@/types';
import type { TimeFormat } from '../scheduleChanges/scheduleChangeLabels';
import { handledItemDetail, handledItemLabel } from './handledItemLabels';
import { useHandledInboxItems } from './useHandledInboxItems';

interface Props {
  refreshKey: number;
  timeFormat: TimeFormat;
  timezone?: string | null;
  onUndone: () => void;
}

function formatHandledAt(iso: string, timeFormat: TimeFormat, timezone?: string | null): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: timeFormat === '12h',
      timeZone: timezone || undefined,
    });
  } catch {
    return iso.slice(0, 10);
  }
}

const buttonClass =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer flex-shrink-0';
const neutralButtonClass = `${buttonClass} bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-200 hover:text-white`;

export default function InboxHandledSection({ refreshKey, timeFormat, timezone, onUndone }: Props) {
  const { items, busyKey, errors, undo } = useHandledInboxItems(refreshKey);
  const [open, setOpen] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  if (items.length === 0) return null;

  const runUndo = async (item: HandledInboxItem) => {
    setConfirmKey(null);
    if (await undo(item)) onUndone();
  };

  return (
    <section className="pt-3.5 border-t border-gunmetal-border/80">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="inbox-history"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[44px] sm:min-h-[36px] flex items-center justify-between gap-2 text-sm font-semibold text-slate-300 hover:text-slate-100 transition-colors cursor-pointer"
      >
        <span>
          Inbox History <span className="font-mono text-xs text-gunmetal-muted">({items.length})</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-gunmetal-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="inbox-history" className="mt-2 space-y-2">
          <p className="text-xs text-gunmetal-muted">
            Items from the last 30 days. Undo returns an item to the Inbox.
          </p>
          <ul className="border border-gunmetal-border rounded-lg bg-gunmetal-canvas/40 divide-y divide-gunmetal-border">
            {items.map((item) => (
              <li key={item.key} className="px-3.5 sm:px-4 py-3 space-y-2">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm text-slate-200 break-words">{handledItemLabel(item, timeFormat)}</p>
                    <p className="text-xs text-gunmetal-muted break-words">
                      {formatHandledAt(item.handledAt, timeFormat, timezone)} · {handledItemDetail(item)}
                    </p>
                    {item.undoBlockedReason && (
                      <p className="text-xs text-gunmetal-muted">Undo unavailable: {item.undoBlockedReason}</p>
                    )}
                  </div>
                  {!item.undoBlockedReason && confirmKey !== item.key && (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => (item.undoDeletesFlight ? setConfirmKey(item.key) : void runUndo(item))}
                      className={neutralButtonClass}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{busyKey === item.key ? 'Undoing...' : 'Undo'}</span>
                    </button>
                  )}
                </div>
                {confirmKey === item.key && (
                  <div className="p-3 rounded-lg bg-rose-950/45 border border-rose-700/70 text-xs text-rose-200 space-y-2.5">
                    <p>
                      This email added the flight. Undo deletes the flight and its price history, and returns the email to
                      the Inbox.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setConfirmKey(null)} className={neutralButtonClass}>
                        Keep Flight
                      </button>
                      <button
                        type="button"
                        onClick={() => void runUndo(item)}
                        className={`${buttonClass} bg-rose-950/60 hover:bg-rose-900/80 border border-rose-700/80 text-rose-200 hover:text-white`}
                      >
                        Undo &amp; Delete Flight
                      </button>
                    </div>
                  </div>
                )}
                {errors[item.key] && (
                  <p role="alert" className="text-xs text-rose-300">
                    {errors[item.key]}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
