'use client';

import { useState, useEffect, useCallback } from 'react';

export function hasUnsavedSnapshotChanges(
  isOpen: boolean,
  initialSnapshot: string,
  currentSnapshot: string,
  extraDraftTexts?: Array<string | null | undefined>
): boolean {
  if (!isOpen || !initialSnapshot) return false;
  if (extraDraftTexts && extraDraftTexts.some((draft) => Boolean(draft && draft.trim()))) {
    return true;
  }
  return currentSnapshot !== initialSnapshot;
}

export function resolveUnsavedPromptZIndex(parentZIndexClass?: string): string {
  return parentZIndexClass === 'z-[60]' ? 'z-[65]' : 'z-[60]';
}

interface UseUnsavedChangesGuardOptions {
  isOpen: boolean;
  isDirty: boolean;
  onClose: () => void;
}

export function useUnsavedChangesGuard({
  isOpen,
  isDirty,
  onClose,
}: UseUnsavedChangesGuardOptions) {
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setShowUnsavedPrompt(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isOpen, isDirty]);

  const handleCloseRequest = useCallback(() => {
    if (isDirty) {
      setShowUnsavedPrompt(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  const confirmDiscard = useCallback(() => {
    setShowUnsavedPrompt(false);
    onClose();
  }, [onClose]);

  const cancelDiscard = useCallback(() => {
    setShowUnsavedPrompt(false);
  }, []);

  return {
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
  };
}