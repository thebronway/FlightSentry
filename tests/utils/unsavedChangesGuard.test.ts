import { describe, it, expect } from 'vitest';
import {
  hasUnsavedSnapshotChanges,
  resolveUnsavedPromptZIndex,
} from '@/hooks/useUnsavedChangesGuard';

describe('unsavedChangesGuard helpers', () => {
  it('returns false when modal is closed or initial snapshot is not yet seeded', () => {
    expect(hasUnsavedSnapshotChanges(false, '{"a":1}', '{"a":2}')).toBe(false);
    expect(hasUnsavedSnapshotChanges(true, '', '{"a":2}')).toBe(false);
    expect(hasUnsavedSnapshotChanges(true, '{"a":1}', '{"a":1}')).toBe(false);
  });

  it('detects serialized form diffs and uncommitted AirlineTagInput draft strings', () => {
    expect(hasUnsavedSnapshotChanges(true, '{"price":""}', '{"price":"295"}')).toBe(true);
    expect(hasUnsavedSnapshotChanges(true, '{"airline":""}', '{"airline":""}', [''])).toBe(false);
    expect(hasUnsavedSnapshotChanges(true, '{"airline":""}', '{"airline":""}', ['   '])).toBe(false);
    expect(hasUnsavedSnapshotChanges(true, '{"airline":""}', '{"airline":""}', ['DL'])).toBe(true);
    expect(
      hasUnsavedSnapshotChanges(true, '{"airline":"DL"}', '{"airline":"DL"}', ['', 'BA'])
    ).toBe(true);
  });

  it('elevates UnsavedChangesPrompt z-index above nested z-[60] sub-modals', () => {
    expect(resolveUnsavedPromptZIndex(undefined)).toBe('z-[60]');
    expect(resolveUnsavedPromptZIndex('z-50')).toBe('z-[60]');
    expect(resolveUnsavedPromptZIndex('z-[60]')).toBe('z-[65]');
  });
});