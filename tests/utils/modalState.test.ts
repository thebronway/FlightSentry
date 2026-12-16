import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  acquireModalLock,
  releaseModalLock,
  isAnyModalOpen,
  getOpenModalCount,
  subscribeModalState,
  resetModalLockState,
} from '@/components/common/modalState';

describe('modalState: ref-counted body scroll lock & open-modal signal', () => {
  beforeEach(() => {
    resetModalLockState();
  });

  afterEach(() => {
    resetModalLockState();
    vi.unstubAllGlobals();
  });

  it('tracks nested modal locks accurately and ignores unbalanced releases', () => {
    const mockBody = { style: { overflow: 'auto', paddingRight: '' } };
    vi.stubGlobal('document', { body: mockBody });

    expect(isAnyModalOpen()).toBe(false);
    expect(getOpenModalCount()).toBe(0);

    // Primary modal opens
    acquireModalLock();
    expect(isAnyModalOpen()).toBe(true);
    expect(getOpenModalCount()).toBe(1);
    expect(mockBody.style.overflow).toBe('hidden');

    // Nested sub-modal opens on top
    acquireModalLock();
    expect(isAnyModalOpen()).toBe(true);
    expect(getOpenModalCount()).toBe(2);
    expect(mockBody.style.overflow).toBe('hidden');

    // Nested sub-modal closes; primary modal remains open and scroll stays locked
    releaseModalLock();
    expect(isAnyModalOpen()).toBe(true);
    expect(getOpenModalCount()).toBe(1);
    expect(mockBody.style.overflow).toBe('hidden');

    // Primary modal closes; original body overflow is restored
    releaseModalLock();
    expect(isAnyModalOpen()).toBe(false);
    expect(getOpenModalCount()).toBe(0);
    expect(mockBody.style.overflow).toBe('auto');

    // Extra release is a safe no-op
    releaseModalLock();
    expect(isAnyModalOpen()).toBe(false);
    expect(getOpenModalCount()).toBe(0);
  });

  it('notifies subscribers only on closed->open and open->closed transitions', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeModalState(listener);

    acquireModalLock();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith(true);

    // Nested modal does not re-emit
    acquireModalLock();
    expect(listener).toHaveBeenCalledTimes(1);

    releaseModalLock();
    expect(listener).toHaveBeenCalledTimes(1);

    // Final modal close emits false
    releaseModalLock();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(false);

    unsubscribe();
    acquireModalLock();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('compensates scrollbar width with body paddingRight on lock and restores on unlock', () => {
    const mockBody = { style: { overflow: 'auto', paddingRight: '4px' } };
    vi.stubGlobal('document', {
      body: mockBody,
      documentElement: { clientWidth: 1265 },
    });
    vi.stubGlobal('window', {
      innerWidth: 1280,
      getComputedStyle: () => ({ paddingRight: '4px' }),
    });

    acquireModalLock();
    expect(mockBody.style.overflow).toBe('hidden');
    expect(mockBody.style.paddingRight).toBe('19px');

    // Nested modal does not double-add scrollbar width
    acquireModalLock();
    expect(mockBody.style.paddingRight).toBe('19px');

    releaseModalLock();
    expect(mockBody.style.paddingRight).toBe('19px');

    // Final release restores original paddingRight
    releaseModalLock();
    expect(mockBody.style.overflow).toBe('auto');
    expect(mockBody.style.paddingRight).toBe('4px');
  });

  it('skips body paddingRight compensation when html already declares scrollbar-gutter: stable', () => {
    const mockBody = { style: { overflow: 'auto', paddingRight: '' } };
    const mockDocEl = { clientWidth: 1265 };
    vi.stubGlobal('document', {
      body: mockBody,
      documentElement: mockDocEl,
    });
    vi.stubGlobal('window', {
      innerWidth: 1280,
      getComputedStyle: (el: unknown) =>
        el === mockDocEl
          ? {
              getPropertyValue: (prop: string) =>
                prop === 'scrollbar-gutter' ? 'stable' : '',
            }
          : { paddingRight: '0px' },
    });

    acquireModalLock();
    expect(mockBody.style.overflow).toBe('hidden');
    expect(mockBody.style.paddingRight).toBe('');

    releaseModalLock();
    expect(mockBody.style.overflow).toBe('auto');
    expect(mockBody.style.paddingRight).toBe('');
  });
});