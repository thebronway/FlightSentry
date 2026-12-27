'use client';

import { useEffect, useState, useCallback } from 'react';
import { X, CheckCheck, Trash2, RefreshCw, Inbox } from 'lucide-react';
import { EmailQueueItem, PendingScheduleAlert, ScheduleEntry, Settings } from '@/types';
import { readJsonResponse } from '@/utils/httpResponse';
import ModalShell from '@/components/common/ModalShell';
import InboxEmailCard, { ActiveFlightSummary } from './InboxEmailCard';
import InboxEmailEditModal from './InboxEmailEditModal';
import InboxScheduleAlertItem from './InboxScheduleAlertItem';
import { useInboxScheduleAlerts } from './useInboxScheduleAlerts';
import { navigateDashboardModalUrl } from '../dashboard/useDashboardRouteModal';

interface Props {
  isOpen: boolean;
  highlightedItemId?: number | null;
  refreshTrigger?: number;
  settings?: Settings | null;
  onClose: () => void;
  onQueueMutated: () => void;
}

export default function InboxModal({
  isOpen,
  highlightedItemId,
  refreshTrigger = 0,
  settings,
  onClose,
  onQueueMutated,
}: Props) {
  const [items, setItems] = useState<EmailQueueItem[]>([]);
  const [flights, setFlights] = useState<ActiveFlightSummary[]>([]);
  const [pointsCurrencies, setPointsCurrencies] = useState<string[]>([]);
  const [defaultFiatCurrency, setDefaultFiatCurrency] = useState<string>('USD');
  const [defaultPassengers, setDefaultPassengers] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [busyIds, setBusyIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [itemErrors, setItemErrors] = useState<Record<number, string>>({});
  const [editingItem, setEditingItem] = useState<EmailQueueItem | null>(null);
  const {
    alerts,
    busyAlertId,
    alertErrors,
    reload: reloadAlerts,
    runAction: runAlertAction,
  } = useInboxScheduleAlerts(isOpen, refreshTrigger);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/email-queue', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const loadedItems = (data.items || []) as EmailQueueItem[];
        setItems(loadedItems);
        setFlights((data.flights || []) as ActiveFlightSummary[]);
        setPointsCurrencies(Array.isArray(data.pointsCurrencies) ? data.pointsCurrencies : []);
        if (typeof data.defaultCurrency === 'string' && data.defaultCurrency) {
          setDefaultFiatCurrency(data.defaultCurrency);
        }
        if (typeof data.defaultPassengers === 'number') {
          setDefaultPassengers(data.defaultPassengers);
        }
        setSelectedIds((prev) =>
          prev.filter((id) => loadedItems.some((it) => it.id === id))
        );
      }
    } catch (err) {
      console.error('Failed to load Inbox email items:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setItemErrors({});
      void fetchQueue();
    }
  }, [isOpen, refreshTrigger, fetchQueue]);

  if (!isOpen) return null;

  const timeFormat = settings?.timeFormat || '12h';
  const totalCount = items.length + alerts.length;
  // A related email goes directly under the alert for the same flight; the rest follow in queue order.
  const linkedEmailIds = new Set(
    alerts.map((a) => a.relatedEmailItemId).filter((id): id is number => id !== null)
  );
  const unlinkedItems = items.filter((it) => !linkedEmailIds.has(it.id));

  const handleAlertAction = async (
    alert: PendingScheduleAlert,
    action: 'accept' | 'dismiss',
    entry?: ScheduleEntry
  ) => {
    const ok = await runAlertAction(
      alert.id,
      action,
      entry ? { airline: entry.airline, flightNumber: entry.flightNumber } : undefined
    );
    if (ok) onQueueMutated();
  };

  const renderEmailItem = (item: EmailQueueItem, linkedToAlert: boolean) => {
    const matchedFlight = item.matchedFlightId
      ? flights.find((f) => f.id === item.matchedFlightId) || null
      : null;
    return (
      <InboxEmailCard
        key={item.id}
        item={item}
        matchedFlight={matchedFlight}
        selected={selectedIds.includes(item.id)}
        highlighted={highlightedItemId === item.id}
        linkedToAlert={linkedToAlert}
        busy={bulkBusy || busyIds.includes(item.id)}
        errorMessage={itemErrors[item.id] || null}
        onToggleSelect={toggleSelectOne}
        onApply={handleApplySingle}
        onEdit={(it) => setEditingItem(it)}
        onDeny={handleDenySingle}
      />
    );
  };

  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((it) => it.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleApplySingle = async (item: EmailQueueItem) => {
    setBusyIds((prev) => [...prev, item.id]);
    setItemErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    try {
      const res = await fetch(`/api/email-queue/${item.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const parsed = await readJsonResponse(res, 'Unable to apply this item');
      if (parsed.ok && parsed.data?.success) {
        setItems((prev) => prev.filter((it) => it.id !== item.id));
        setSelectedIds((prev) => prev.filter((id) => id !== item.id));
        onQueueMutated();
      } else {
        setItemErrors((prev) => ({
          ...prev,
          [item.id]: parsed.errorMessage || 'Unable to apply this item',
        }));
      }
    } catch (err: any) {
      setItemErrors((prev) => ({
        ...prev,
        [item.id]: err?.message || 'Network error applying item',
      }));
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== item.id));
    }
  };

  const handleDenySingle = async (item: EmailQueueItem) => {
    setBusyIds((prev) => [...prev, item.id]);
    setItemErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      const res = await fetch(`/api/email-queue/${item.id}/deny`, {
        method: 'POST',
      });
      const parsed = await readJsonResponse(res, 'Unable to dismiss this item');
      if (parsed.ok) {
        setItems((prev) => prev.filter((it) => it.id !== item.id));
        setSelectedIds((prev) => prev.filter((id) => id !== item.id));
        onQueueMutated();
      } else {
        setItemErrors((prev) => ({
          ...prev,
          [item.id]: parsed.errorMessage || 'Unable to dismiss this item',
        }));
      }
    } catch (err: any) {
      setItemErrors((prev) => ({
        ...prev,
        [item.id]: err?.message || 'Network error dismissing item',
      }));
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== item.id));
    }
  };

  const handleBulkAction = async (action: 'apply' | 'deny') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setItemErrors({});

    try {
      const res = await fetch('/api/email-queue/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ids: selectedIds }),
      });
      const parsed = await readJsonResponse(res, 'Bulk Inbox action failed');
      const data = parsed.data;
      if (parsed.ok && data?.success) {
        if (action === 'deny') {
          setItems((prev) => prev.filter((it) => !selectedIds.includes(it.id)));
          setSelectedIds([]);
        } else {
          const appliedIds = new Set(
            ((data.applied || []) as Array<{ queueItemId: number }>).map(
              (a) => a.queueItemId
            )
          );
          const failures = (data.failed || []) as Array<{ id: number; error: string }>;
          const errMap: Record<number, string> = {};
          for (const f of failures) {
            errMap[f.id] = f.error;
          }
          setItemErrors(errMap);
          setItems((prev) => prev.filter((it) => !appliedIds.has(it.id)));
          setSelectedIds((prev) => prev.filter((id) => !appliedIds.has(id)));
        }
        onQueueMutated();
      } else {
        const errMsg = parsed.errorMessage || 'Bulk Inbox action failed';
        const errMap: Record<number, string> = {};
        for (const id of selectedIds) {
          errMap[id] = errMsg;
        }
        setItemErrors(errMap);
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Network error during bulk operation';
      const errMap: Record<number, string> = {};
      for (const id of selectedIds) {
        errMap[id] = errMsg;
      }
      setItemErrors(errMap);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={onClose}
        tier="tier3"
        disableEscape={Boolean(editingItem)}
      >
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-gunmetal-border flex items-center justify-between bg-gunmetal-nav/80">
            <div className="flex items-center gap-2.5">
              <Inbox className="w-5 h-5 text-sky-400" />
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                  <span>Inbox</span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-sky-950 text-sky-300 border border-sky-800/60">
                    {totalCount}
                  </span>
                </h2>
                <p className="text-xs text-gunmetal-muted">
                  Review bookings, schedule changes and cancellations from airline emails, and schedule changes found by price checks.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void fetchQueue();
                  void reloadAlerts();
                }}
                disabled={loading}
                title="Refresh Inbox"
                className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Inbox"
                className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {items.length > 0 && (
            <div className="px-4 sm:px-6 py-2.5 border-b border-gunmetal-border bg-gunmetal-canvas/70 flex flex-wrap items-center justify-between gap-2.5">
              <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
                />
                <span>
                  {selectedIds.length > 0
                    ? `${selectedIds.length} of ${items.length} selected`
                    : `Select All Emails (${items.length})`}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={selectedIds.length === 0 || bulkBusy}
                  onClick={() => void handleBulkAction('deny')}
                  className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-950/60 hover:bg-rose-900/80 border border-rose-700/80 text-rose-200 hover:text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Deny Selected</span>
                </button>

                <button
                  type="button"
                  disabled={selectedIds.length === 0 || bulkBusy}
                  onClick={() => void handleBulkAction('apply')}
                  className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 hover:text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{bulkBusy ? 'Applying...' : 'Add / Apply Selected'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Queue Items List */}
          <div className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-3.5 min-h-0">
            {loading ? (
              <div className="py-12 text-center text-xs text-gunmetal-muted">
                Loading Inbox...
              </div>
            ) : totalCount === 0 ? (
              <div className="py-14 text-center border-2 border-dashed border-gunmetal-border rounded-xl bg-gunmetal-canvas/30 space-y-2">
                <Inbox className="w-7 h-7 text-gunmetal-muted mx-auto" />
                <p className="text-sm font-semibold text-slate-300">Inbox is empty</p>
                <p className="text-xs text-gunmetal-muted max-w-md mx-auto">
                  New airline confirmations, schedule changes and cancellations, from email or price checks, will appear here for your review.
                </p>
              </div>
            ) : (
              <>
                {alerts.map((alert) => {
                  const linkedItem =
                    alert.relatedEmailItemId !== null
                      ? items.find((it) => it.id === alert.relatedEmailItemId) || null
                      : null;
                  return (
                    <div key={`alert-${alert.id}`} className="space-y-3.5">
                      <InboxScheduleAlertItem
                        alert={alert}
                        busy={busyAlertId === alert.id}
                        errorMessage={alertErrors[alert.id] || null}
                        currency={settings?.currency}
                        timeFormat={timeFormat}
                        onSwitch={(a, entry) => void handleAlertAction(a, 'accept', entry)}
                        onAcknowledge={(a) => void handleAlertAction(a, 'accept')}
                        onDismiss={(a) => void handleAlertAction(a, 'dismiss')}
                        onOpenFlight={(flightId) => navigateDashboardModalUrl(`/dashboard/flights/${flightId}`)}
                      />
                      {linkedItem && renderEmailItem(linkedItem, true)}
                    </div>
                  );
                })}
                {unlinkedItems.map((item) => renderEmailItem(item, false))}
              </>
            )}
          </div>
        </ModalShell>

      <InboxEmailEditModal
        isOpen={Boolean(editingItem)}
        item={editingItem}
        flights={flights}
        pointsCurrencies={pointsCurrencies}
        defaultFiatCurrency={defaultFiatCurrency}
        defaultPassengers={defaultPassengers}
        onClose={() => setEditingItem(null)}
        onApplied={(appliedId) => {
          setItems((prev) => prev.filter((it) => it.id !== appliedId));
          setSelectedIds((prev) => prev.filter((id) => id !== appliedId));
          onQueueMutated();
        }}
      />
    </>
  );
}