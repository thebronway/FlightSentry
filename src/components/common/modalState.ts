type ModalStateListener = (isOpen: boolean) => void;

let openModalCount = 0;
let previousBodyOverflow = '';
const listeners = new Set<ModalStateListener>();

function notifyListeners(): void {
  const isOpen = openModalCount > 0;
  listeners.forEach((listener) => listener(isOpen));
}

export function acquireModalLock(): void {
  const wasClosed = openModalCount === 0;
  openModalCount += 1;

  if (wasClosed) {
    if (typeof document !== 'undefined') {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    notifyListeners();
  }
}

export function releaseModalLock(): void {
  if (openModalCount === 0) return;
  openModalCount -= 1;

  if (openModalCount === 0) {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = previousBodyOverflow;
      previousBodyOverflow = '';
    }
    notifyListeners();
  }
}

export function isAnyModalOpen(): boolean {
  return openModalCount > 0;
}

export function getOpenModalCount(): number {
  return openModalCount;
}

export function subscribeModalState(listener: ModalStateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetModalLockState(): void {
  openModalCount = 0;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = previousBodyOverflow;
  }
  previousBodyOverflow = '';
  listeners.clear();
}