'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpCircle, BookOpen, Container, ExternalLink, Info, AlertTriangle, AlertCircle, ShieldAlert, X, Clock } from 'lucide-react';
import { UpdateBannerStatus } from '@/types';
import { isSecurityAnnouncement } from '@/utils/announcements';
import { getVersionUpdateSeverity } from '@/utils/semver';
import { isSafeHttpUrl } from '@/utils/url';
import { isAnyModalOpen, subscribeModalState } from '@/components/common/modalState';
import SafeRichText from '../common/SafeRichText';

export const UPDATES_CHANGED_EVENT = 'flightsentry:updates-changed';

const CHANGELOG_URL = 'https://github.com/thebronway/FlightSentry/blob/main/CHANGELOG.md';
const DOCKER_HUB_URL = 'https://hub.docker.com/r/thebronway/flightsentry';

function areUpdateStatusesEqual(
  a: UpdateBannerStatus | null,
  b: UpdateBannerStatus
): boolean {
  if (!a) return false;
  if (
    a.currentVersion !== b.currentVersion ||
    a.latestVersion !== b.latestVersion ||
    a.updateAvailable !== b.updateAvailable ||
    a.showUpdateBanner !== b.showUpdateBanner ||
    a.githubSyncEnabled !== b.githubSyncEnabled ||
    a.lastCheckedAt !== b.lastCheckedAt ||
    a.lastSyncStatus !== b.lastSyncStatus ||
    Boolean(a.encryptionKeyMismatch) !== Boolean(b.encryptionKeyMismatch) ||
    (a.migrationFailure?.failedAt ?? null) !== (b.migrationFailure?.failedAt ?? null) ||
    (a.migrationFailure?.reason ?? null) !== (b.migrationFailure?.reason ?? null) ||
    a.announcements.length !== b.announcements.length
  ) {
    return false;
  }
  for (let i = 0; i < a.announcements.length; i++) {
    const x = a.announcements[i];
    const y = b.announcements[i];
    if (
      x.id !== y.id ||
      x.severity !== y.severity ||
      isSecurityAnnouncement(x) !== isSecurityAnnouncement(y) ||
      x.title !== y.title ||
      x.message !== y.message ||
      x.linkUrl !== y.linkUrl ||
      x.linkText !== y.linkText
    ) {
      return false;
    }
  }
  return true;
}

interface SystemBannersProps {
  initialStatus?: UpdateBannerStatus | null;
}

export default function SystemBanners({ initialStatus = null }: SystemBannersProps) {
  const pathname = usePathname();
  const isLoginPage = pathname === '/login';
  const [status, setStatus] = useState<UpdateBannerStatus | null>(initialStatus);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const deferredRefreshRef = useRef(false);

  const loadStatus = useCallback(async () => {
    if (isLoginPage) return;
    try {
      const res = await fetch('/api/updates', { cache: 'no-store' });
      if (res.ok) {
        const data: UpdateBannerStatus = await res.json();
        setStatus(prev => (areUpdateStatusesEqual(prev, data) ? prev : data));
      }
    } catch {
      // Silent fallback when offline or restarting
    }
  }, [isLoginPage]);

  useEffect(() => {
    if (isLoginPage) return;
    if (!initialStatus) {
      void loadStatus();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !isAnyModalOpen()) {
        void loadStatus();
      }
    };

    const handleFocusSync = () => {
      if (!isAnyModalOpen()) {
        void loadStatus();
      }
    };

    const handleExternalUpdate = () => {
      if (isAnyModalOpen()) {
        deferredRefreshRef.current = true;
        return;
      }
      deferredRefreshRef.current = false;
      void loadStatus();
    };

    const unsubscribeModal = subscribeModalState((modalOpen) => {
      if (!modalOpen && deferredRefreshRef.current) {
        deferredRefreshRef.current = false;
        void loadStatus();
      }
    });

    window.addEventListener('focus', handleFocusSync);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener(UPDATES_CHANGED_EVENT, handleExternalUpdate);

    // Visibility-aware background poll (every 5 minutes) so open tabs surface new banners automatically
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !isAnyModalOpen()) {
        void loadStatus();
      }
    }, 5 * 60 * 1000);

    return () => {
      unsubscribeModal();
      window.removeEventListener('focus', handleFocusSync);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener(UPDATES_CHANGED_EVENT, handleExternalUpdate);
      clearInterval(pollInterval);
    };
  }, [isLoginPage, initialStatus, loadStatus]);

  if (isLoginPage) return null;

  const handleDismissUpdate = async (mode: '24h' | 'forever') => {
    if (!status?.latestVersion || busyAction) return;
    setBusyAction(`update-${mode}`);
    try {
      const res = await fetch('/api/updates/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'update',
          version: status.latestVersion,
          mode,
        }),
      });
      if (res.ok) {
        const updated: UpdateBannerStatus = await res.json();
        setStatus(updated);
        window.dispatchEvent(new Event(UPDATES_CHANGED_EVENT));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDismissAnnouncement = async (id: string) => {
    if (busyAction) return;
    setBusyAction(`announcement-${id}`);
    try {
      const res = await fetch('/api/updates/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'announcement',
          id,
        }),
      });
      if (res.ok) {
        const updated: UpdateBannerStatus = await res.json();
        setStatus(updated);
        window.dispatchEvent(new Event(UPDATES_CHANGED_EVENT));
      }
    } finally {
      setBusyAction(null);
    }
  };

  if (!status) return null;

  const hasUpdateBanner = Boolean(status.showUpdateBanner && status.latestVersion);
  const hasAnnouncements = status.announcements.length > 0;
  const hasKeyMismatch = Boolean(status.encryptionKeyMismatch);
  const migrationFailure = status.migrationFailure ?? null;

  if (!hasUpdateBanner && !hasAnnouncements && !hasKeyMismatch && !migrationFailure) return null;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 space-y-3">
      {/* Fail-Safe SQLite Schema Migration Recovery Notice */}
      {migrationFailure && (
        <div
          role="alert"
          className="rounded-lg px-4 py-3 border shadow-sm bg-rose-950/45 border-rose-700/70 text-rose-100 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm min-w-0 space-y-1">
            <div className="font-bold text-white">
              Database Schema Migration Aborted Safely (v{migrationFailure.targetVersion})
            </div>
            <p className="text-xs leading-relaxed opacity-95">
              Automatic schema migration failed verification ({migrationFailure.reason}). Your original{' '}
              <code className="px-1 py-0.5 rounded bg-black/30 border border-white/10 font-mono text-[11px]">
                flightsentry.db
              </code>{' '}
              was left untouched and background worker jobs are paused to prevent data corruption.
              {migrationFailure.snapshotFileName ? (
                <>
                  {' '}Pre-migration snapshot{' '}
                  <code className="px-1 py-0.5 rounded bg-black/30 border border-white/10 font-mono text-[11px]">
                    {migrationFailure.snapshotFileName}
                  </code>{' '}
                  was saved.
                </>
              ) : null}{' '}
              Go to{' '}
              <a
                href="/settings/data"
                className="underline font-semibold text-rose-200 hover:text-white"
              >
                Settings &rarr; Backup &amp; Data
              </a>{' '}
              to download a portable JSON backup (or your pre-migration snapshot), then start a fresh database on the updated image and restore your backup—or roll back to your previous Docker image tag.
            </p>
          </div>
        </div>
      )}

      {/* Encryption Key Mismatch Warning */}
      {hasKeyMismatch && (
        <div
          role="alert"
          className="rounded-lg px-4 py-3 border shadow-sm bg-amber-950/45 border-amber-700/70 text-amber-100 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm min-w-0 space-y-1">
            <div className="font-bold text-white">
              Encryption Key Mismatch Detected
            </div>
            <p className="text-xs leading-relaxed opacity-95">
              One or more stored API keys, webhook URLs, or passwords could not be decrypted with the active{' '}
              <code className="px-1 py-0.5 rounded bg-black/30 border border-white/10 font-mono text-[11px]">
                ENCRYPTION_SECRET
              </code>
              . Restore the original encryption key or re-enter the affected credentials in{' '}
              <a href="/settings/data-sources" className="underline font-semibold text-amber-300 hover:text-white">
                Settings
              </a>
              .
            </p>
          </div>
        </div>
      )}

      {/* Security Notices: cannot be dismissed, and disappear after updating */}
      {status.announcements.filter(isSecurityAnnouncement).map((item) => (
        <div
          key={item.id}
          role="alert"
          className="rounded-lg px-4 py-3 border shadow-sm bg-rose-950/45 border-rose-700/70 text-rose-100 flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm min-w-0 space-y-1">
            <div className="font-bold text-white">{item.title}</div>
            <p className="text-xs leading-relaxed opacity-95">
              <SafeRichText text={item.message} />
            </p>
            <p className="text-xs leading-relaxed opacity-95">
              You have v{status.currentVersion}. This notice disappears after you update.
            </p>
            <a
              href={isSafeHttpUrl(item.linkUrl) ? item.linkUrl! : CHANGELOG_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold underline text-rose-200 hover:text-white transition-colors"
            >
              <span>{item.linkText?.trim() || 'Release Notes'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      ))}

      {/* Update Available Banner */}
      {hasUpdateBanner && status.latestVersion && (
        <div
          role="region"
          aria-label="Application update available"
          className="rounded-lg bg-emerald-950/45 border border-emerald-700/65 px-4 py-3 text-emerald-100 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <ArrowUpCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs sm:text-sm min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-emerald-50">
                  Update Available: FlightSentry v{status.latestVersion}
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-xs font-semibold ${
                    getVersionUpdateSeverity(status.currentVersion, status.latestVersion) === 'major'
                      ? 'bg-rose-950/60 border-rose-800/60 text-rose-300'
                      : 'bg-amber-950/60 border-amber-800/60 text-amber-300'
                  }`}
                >
                  Current: v{status.currentVersion}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs">
                <a
                  href={CHANGELOG_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-white underline transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>GitHub Release Notes</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={DOCKER_HUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-white underline transition-colors"
                >
                  <Container className="w-3.5 h-3.5" />
                  <span>Docker Hub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-end lg:self-center flex-shrink-0">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleDismissUpdate('24h')}
              className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-300" />
              <span>Dismiss for 24 hrs</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleDismissUpdate('forever')}
              className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-gunmetal-card/80 hover:bg-gunmetal-border border border-emerald-800/70 text-emerald-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Dismiss forever</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Announcement Banners */}
      {status.announcements.filter((item) => !isSecurityAnnouncement(item)).map((item) => {
        const isWarning = item.severity === 'warning';
        const validLink = isSafeHttpUrl(item.linkUrl) ? item.linkUrl : null;

        return (
          <div
            key={item.id}
            role="region"
            aria-label={item.title}
            className={`rounded-lg px-4 py-3 border shadow-sm flex items-start justify-between gap-3 ${
              isWarning
                ? 'bg-amber-950/45 border-amber-700/70 text-amber-100'
                : 'bg-sky-950/45 border-sky-800/65 text-slate-100'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              {isWarning ? (
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-sky-400 flex-shrink-0 mt-0.5" />
              )}
              <div className="text-xs sm:text-sm min-w-0 space-y-1">
                <div className="font-bold text-white">{item.title}</div>
                <p className="text-xs leading-relaxed opacity-95">
                  <SafeRichText text={item.message} />
                </p>
                {validLink && (
                  <div className="pt-0.5">
                    <a
                      href={validLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 text-xs font-semibold underline transition-colors ${
                        isWarning
                          ? 'text-amber-300 hover:text-white'
                          : 'text-sky-300 hover:text-white'
                      }`}
                    >
                      <span>{item.linkText?.trim() || 'Learn more'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleDismissAnnouncement(item.id)}
              title="Dismiss announcement"
              aria-label={`Dismiss announcement: ${item.title}`}
              className={`min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-md border flex items-center justify-center flex-shrink-0 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
                isWarning
                  ? 'bg-amber-900/40 hover:bg-amber-800/60 border-amber-700/60 text-amber-200 hover:text-white'
                  : 'bg-sky-900/40 hover:bg-sky-800/60 border-sky-700/60 text-sky-200 hover:text-white'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}