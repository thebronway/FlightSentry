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

function extractServerSecretMetadata(data: Settings): Partial<Settings> {
  const meta: Partial<Settings> = {};
  for (const [key, val] of Object.entries(data)) {
    if (key.startsWith('has') || key.startsWith('masked')) {
      (meta as Record<string, unknown>)[key] = val;
    }
  }
  return meta;
}

export function useOnboardingAutoSave({
  isOpen,
  settings,
  onSettingsUpdated,
  showFeedback,
}: UseOnboardingAutoSaveParams) {
  const [draftSettings, setDraftSettings] = useState<Settings | null>(settings);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);

  const lastPersistedSettingsRef = useRef<Settings | null>(settings);
  const lastServerSettingsRef = useRef<Settings | null>(settings);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncFromSettings = useCallback((nextSettings: Settings | null) => {
    if (nextSettings) {
      setDraftSettings(nextSettings);
      lastPersistedSettingsRef.current = nextSettings;
      lastServerSettingsRef.current = nextSettings;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  const persistSettings = useCallback(
    async (
      updated: Settings,
      options?: { mode?: 'background' | 'navigation'; toastMessage?: string }
    ): Promise<boolean> => {
      const mode = options?.mode ?? 'background';
      const prev = lastPersistedSettingsRef.current;
      const patch = diffSettingsPatch(prev, updated);
      if (prev && Object.keys(patch).length === 0) {
        if (mode === 'navigation' && lastServerSettingsRef.current) {
          onSettingsUpdated(lastServerSettingsRef.current);
        }
        return true;
      }

      if (mode === 'navigation') {
        setIsNavigating(true);
      } else {
        setIsAutoSaving(true);
      }

      try {
        const res = await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const savedServer = data as Settings;
          const secretMeta = extractServerSecretMetadata(savedServer);
          lastServerSettingsRef.current = savedServer;
          lastPersistedSettingsRef.current = { ...updated, ...secretMeta };

          // Merge only server-computed has*/masked* flags without clobbering active user inputs
          setDraftSettings((current) => {
            if (!current) return savedServer;
            let metaChanged = false;
            for (const [k, v] of Object.entries(secretMeta)) {
              if ((current as unknown as Record<string, unknown>)[k] !== v) {
                metaChanged = true;
                break;
              }
            }
            return metaChanged ? { ...current, ...secretMeta } : current;
          });

          if (mode === 'navigation') {
            onSettingsUpdated(savedServer);
          }
          if (options?.toastMessage) {
            showFeedback(options.toastMessage, 'success');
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
        if (mode === 'navigation') {
          setIsNavigating(false);
        } else {
          setIsAutoSaving(false);
        }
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
      void persistSettings(draftSettings, { mode: 'background' });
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
      if (lastServerSettingsRef.current) {
        onSettingsUpdated(lastServerSettingsRef.current);
      }
      return true;
    }
    return persistSettings(draftSettings, { mode: 'navigation' });
  }, [draftSettings, onSettingsUpdated, persistSettings]);

  const markOnboardingCompleted = useCallback(async (): Promise<Settings | undefined> => {
    if (!draftSettings) return undefined;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const finalized: Settings = { ...draftSettings, onboardingCompleted: 1 };
    const ok = await persistSettings(finalized, { mode: 'navigation' });
    return ok ? lastServerSettingsRef.current ?? finalized : draftSettings;
  }, [draftSettings, persistSettings]);

  return {
    draftSettings,
    setDraftSettings,
    isAutoSaving,
    isNavigating,
    lastPersistedSettingsRef: lastServerSettingsRef,
    syncFromSettings,
    flushPendingChanges,
    markOnboardingCompleted,
  };
}