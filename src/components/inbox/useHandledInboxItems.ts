'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HandledInboxItem } from '@/types';
import { readJsonResponse } from '@/utils/httpResponse';

/** Items handled in the last 30 days, reloaded when `refreshKey` changes, and their Undo action. */
export function useHandledInboxItems(refreshKey: number) {
  const [items, setItems] = useState<HandledInboxItem[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/inbox/handled', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: HandledInboxItem[] };
        if (!cancelled) setItems(data.items || []);
      } catch (err) {
        console.error('Failed to load Inbox History:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const undo = useCallback(async (item: HandledInboxItem): Promise<boolean> => {
    setBusyKey(item.key);
    setErrors({});
    try {
      const res = await fetch(`/api/inbox/handled/${item.key}/undo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deleteFlight: item.undoDeletesFlight }),
      });
      const parsed = await readJsonResponse(res, 'Unable to undo this item');
      if (!parsed.ok) {
        setErrors({ [item.key]: parsed.errorMessage || 'Unable to undo this item' });
        return false;
      }
      setItems((prev) => prev.filter((i) => i.key !== item.key));
      return true;
    } catch {
      setErrors({ [item.key]: 'Network error undoing this item' });
      return false;
    } finally {
      setBusyKey(null);
    }
  }, []);

  return { items, busyKey, errors, undo };
}
