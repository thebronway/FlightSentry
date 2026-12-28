'use client';

import { useEffect, useState, useCallback } from 'react';
import { X, CheckCheck, Trash2, RefreshCw, Inbox } from 'lucide-react';
import { InboxContents, InboxEmailItem, InboxFlightSummary, PendingScheduleAlert, ScheduleEntry, Settings } from '@/types';
import { readJsonResponse } from '@/utils/httpResponse';
import ModalShell from '@/components/common/ModalShell';
import InboxEmailCard from './InboxEmailCard';
import InboxEmailEditModal from './InboxEmailEditModal';
import InboxHandledSection from './InboxHandledSection';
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
  const [items, setItems] = useState<InboxEmailItem[]>([]);
  const [flights, setFlights] = useState<InboxFlightSummary[]>([]);
  const [pointsCurrencies, setPointsCurrencies] = useState<string[]>([]);
  const [defaultFiatCurrency, setDefaultFiatCurrency] = useState<string>('USD');
  const [defaultPassengers, setDefaultPassengers] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [busyIds, setBusyIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [itemErrors, setItemErrors] = useState<Record<number, string>>({});
  const [handledRefreshKey, setHandledRefreshKey] = useState(0);
  const [editingItem, setEditingItem] = useState<InboxEmailItem | null>(null);
  const {
    alerts,
    setAlerts,
    setAlertErrors,
    busyAlertId,
    alertErrors,
    runAction: runAlertAction,
  } = useInboxScheduleAlerts();

  const fetchInbox = useCallback(async (options: { quiet?: boolean } = {}) => {
    if (!options.quiet) setLoading(true);
    setHandledRefreshKey((prev) => prev + 1);
    try {
      const res = await fetch('/api/inbox', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as Partial<InboxContents>;
        const loadedItems = data.emails || [];
        setItems(loadedItems);
        setAlerts(data.scheduleChanges || []);
        setFlights(data.flights || []);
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
      console.error('Failed to load the Inbox:', err);
    } finally {
      setLoading(false);
    }
  }, [setAlerts]);

  useEffect(() => {
    if (isOpen) {
      setItemErrors({});
      setAlertErrors({});
      void fetchInbox();
    }
  }, [isOpen, refreshTrigger, fetchInbox, setAlertErrors]);

  if (!isOpen) return null;

  const timeFormat = settings?.timeFormat || '12h';
  // An email for the same change as a schedule change is shown inside that item, so it is one Inbox item.
  const linkedEmailIds = new Set(
    alerts
      .map((a) => a.relatedEmailId)
      .filter((id): id is number => id !== null && items.some((it) => it.id === id))
  );
  const unlinkedItems = items.filter((it) => !linkedEmailIds.has(it.id));
  const totalCount = unlinkedItems.length + alerts.length;

  // The server closes both halves of a paired item; this removes the other half from the list.
  const removeEmail = (emailId: number) => {
    setItems((prev) => prev.filter((it) => it.id !== emailId));
    setSelectedIds((prev) => prev.filter((id) => id !== emailId));
    setAlerts((prev) => prev.filter((a) => a.relatedEmailId !== emailId));
  };

  const handleMutated = () => {
    setHandledRefreshKey((prev) => prev + 1);
    onQueueMutated();
  };

  const handleAlertAction = async (
    alert: PendingScheduleAlert,
    action: 'accept' | 'dismiss',
    entry?: ScheduleEntry,
    options?: { stopTracking: boolean }
  ) => {
    const ok = await runAlertAction(
      alert.id,
      action,
      entry ? { airline: entry.airline, flightNumber: entry.flightNumber } : options
    );
    if (ok) {
      if (alert.relatedEmailId !== null) removeEmail(alert.relatedEmailId);
      handleMutated();
    }
  };

  const renderEmailItem = (item: InboxEmailItem, embedded: boolean) => {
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
        embedded={embedded}
        busy={bulkBusy || busyIds.includes(item.id)}
        errorMessage={embedded ? null : itemErrors[item.id] || null}
        onToggleSelect={toggleSelectOne}
        onApply={handleApplySingle}
        onEdit={(it) => setEditingItem(it)}
        onDeny={handleDenySingle}
      />
    );
  };

  const allSelected = unlinkedItems.length > 0 && selectedIds.length === unlinkedItems.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(unlinkedItems.map((it) => it.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleApplySingle = async (item: InboxEmailItem) => {
    setBusyIds((prev) => [...prev, item.id]);
    setItemErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    try {
      const res = await fetch(`/api/inbox/emails/${item.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const parsed = await readJsonResponse(res, 'Unable to apply this item');
      if (parsed.ok && parsed.data?.success) {
        removeEmail(item.id);
        handleMutated();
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

  const handleDenySingle = async (item: InboxEmailItem) => {
    setBusyIds((prev) => [...prev, item.id]);
    setItemErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      const res = await fetch(`/api/inbox/emails/${item.id}/deny`, {
        method: 'POST',
      });
      const parsed = await readJsonResponse(res, 'Unable to dismiss this item');
      if (parsed.ok) {
        removeEmail(item.id);
        handleMutated();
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
      const res = await fetch('/api/inbox/emails/bulk', {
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
            ((data.applied || []) as Array<{ emailId: number }>).map(
              (a) => a.emailId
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
        handleMutated();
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
                  void fetchInbox();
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
          {unlinkedItems.length > 0 && (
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
                    ? `${selectedIds.length} of ${unlinkedItems.length} selected`
                    : `Select All Emails (${unlinkedItems.length})`}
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

          {/* Inbox Items List */}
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
                    alert.relatedEmailId !== null
                      ? items.find((it) => it.id === alert.relatedEmailId) || null
                      : null;
                  return (
                    <InboxScheduleAlertItem
                      key={`alert-${alert.id}`}
                      alert={alert}
                      busy={busyAlertId === alert.id || (linkedItem !== null && busyIds.includes(linkedItem.id))}
                      errorMessage={alertErrors[alert.id] || null}
                      currency={settings?.currency}
                      timeFormat={timeFormat}
                      onSwitch={(a, entry) => void handleAlertAction(a, 'accept', entry)}
                      onAcknowledge={(a) => void handleAlertAction(a, 'accept')}
                      onDismiss={(a) => void handleAlertAction(a, 'dismiss')}
                      onStopTracking={(a) => void handleAlertAction(a, 'dismiss', undefined, { stopTracking: true })}
                      onOpenFlight={(flightId) => navigateDashboardModalUrl(`/dashboard/flights/${flightId}`)}
                      linkedEmail={
                        linkedItem && {
                          actions: {
                            isCancellation: linkedItem.eventType === 'cancellation',
                            canApply: linkedItem.matchedFlightId !== null,
                            onApply: () => void handleApplySingle(linkedItem),
                            onReview: () => setEditingItem(linkedItem),
                          },
                          content: renderEmailItem(linkedItem, true),
                          errorMessage: itemErrors[linkedItem.id] || null,
                        }
                      }
                    />
                  );
                })}
                {unlinkedItems.map((item) => renderEmailItem(item, false))}
              </>
            )}
            <InboxHandledSection
              refreshKey={handledRefreshKey}
              timeFormat={timeFormat}
              timezone={settings?.timezone}
              onUndone={() => {
                void fetchInbox({ quiet: true });
                onQueueMutated();
              }}
            />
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
          removeEmail(appliedId);
          handleMutated();
        }}
      />
    </>
  );
}