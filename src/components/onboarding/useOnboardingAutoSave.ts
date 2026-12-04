'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Settings } from '@/types';
import { areSettingsShallowEqual, diffSettingsPatch } from '@/utils/settingsHelpers';

interface UseOnboardingAutoSaveParams {
  isOpen: boolean;
  settings: Settings | null;
  onSettingsUpdated: (updated: Settings) => void;
  showFeedback: (message: string, type?: 'success' | 'error') => void;
}

export function useOnboardingAutoSave({
  isOpen,
  settings,
  onSettingsUpdated,
  showFeedback,
}: UseOnboardingAutoSaveParams) {
  const [draftSettings, setDraftSettings] = useState<Settings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [autoSavedPulse, setAutoSavedPulse] = useState(false);

  const lastPersistedSettingsRef = useRef<Settings | null>(settings);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncFromSettings = useCallback((nextSettings: Settings | null) => {
    setAutoSavedPulse(false);
    if (nextSettings) {
      setDraftSettings(nextSettings);
      lastPersistedSettingsRef.current = nextSettings;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  const persistSettings = useCallback(
    async (updated: Settings, toastMessage?: string): Promise<boolean> => {
      const prev = lastPersistedSettingsRef.current;
      const patch = diffSettingsPatch(prev, updated);
      if (prev && Object.keys(patch).length === 0) {
        return true;
      }

      setSaving(true);
      try {
        const res = await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          lastPersistedSettingsRef.current = data;
          setDraftSettings(data);
          onSettingsUpdated(data);
          setAutoSavedPulse(true);
          if (toastMessage) {
            showFeedback(toastMessage, 'success');
          }
          return true;
        }
        const errMsg = Array.isArray(data.error)
          ? data.error[0]?.message || 'Validation failed'
          : data.error || 'Failed to save settings';
        showFeedback(errMsg, 'error');
        return false;
      } catch (err: any) {
        showFeedback(err?.message || 'Network error saving settings', 'error');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [onSettingsUpdated, showFeedback]
  );

  // Automatically persist any modified settings after a short debounce
  useEffect(() => {
    if (!isOpen || !draftSettings) return;
    if (areSettingsShallowEqual(draftSettings, lastPersistedSettingsRef.current)) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      void persistSettings(draftSettings);
    }, 500);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [isOpen, draftSettings, persistSettings]);

  const flushPendingChanges = useCallback(async (): Promise<boolean> => {
    if (!draftSettings) return true;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (areSettingsShallowEqual(draftSettings, lastPersistedSettingsRef.current)) {
      return true;
    }
    return persistSettings(draftSettings);
  }, [draftSettings, persistSettings]);

  const markOnboardingCompleted = useCallback(async (): Promise<Settings | undefined> => {
    if (!draftSettings) return undefined;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const finalized: Settings = { ...draftSettings, onboardingCompleted: 1 };
    const ok = await persistSettings(finalized);
    return ok ? finalized : draftSettings;
  }, [draftSettings, persistSettings]);

  return {
    draftSettings,
    setDraftSettings,
    saving,
    autoSavedPulse,
    lastPersistedSettingsRef,
    syncFromSettings,
    flushPendingChanges,
    markOnboardingCompleted,
  };
}