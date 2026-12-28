import { alertStateDb } from '@/db/alertState';
import { settingsDb } from '@/db/settings';
import type { AnnouncementItem } from '@/types';
import type { AlertType } from '@/utils/notificationChoices';
import { isSecurityAnnouncement } from '@/utils/announcements';
import { getUpdateBannerStatus } from './githubSync';
import { hasRecipients, sendNotification } from './notifications';
import { formatRegularUpdateAlert, formatSecurityUpdateAlert } from './notifications/templates/updateAlerts';

const STATE_KEY = 'updates';

interface UpdateAlertState {
  securityIds: string[]; // Security notices already sent
  version: string | null; // The latest release already sent
}

const EMPTY_STATE: UpdateAlertState = { securityIds: [], version: null };

const updateState = <R>(change: (state: UpdateAlertState) => { state: UpdateAlertState; result: R }): R =>
  alertStateDb.update(STATE_KEY, EMPTY_STATE, change);

/** Alerts once per security notice and once per release, from the last GitHub check. */
export async function sendUpdateAlerts(): Promise<void> {
  const settings = settingsDb.get();
  const status = await getUpdateBannerStatus({ triggerBackgroundRefresh: false });
  if (!status.githubSyncEnabled) return;

  const notices = status.announcements.filter(isSecurityAnnouncement);
  const canSendSecurity = hasRecipients(settings, ['security']);
  const newNotices = updateState<AnnouncementItem[]>((state) => {
    const unsent = canSendSecurity ? notices.filter((n) => !state.securityIds.includes(n.id)) : [];
    return {
      state: { ...state, securityIds: [...state.securityIds, ...unsent.map((n) => n.id)] },
      result: unsent,
    };
  });
  for (const notice of newNotices) {
    const alert = formatSecurityUpdateAlert(settings, notice, status);
    if (!(await sendNotification(settings, 'security', alert))) {
      updateState((state) => ({
        state: { ...state, securityIds: state.securityIds.filter((id) => id !== notice.id) },
        result: undefined,
      }));
    }
  }

  const version = status.latestVersion;
  if (!status.showUpdateBanner || !version) return;
  // Channels that got the security notice for this update do not need a second message
  const skipIfChosen: AlertType | undefined = notices.length > 0 ? 'security' : undefined;
  const previousVersion = updateState<string | null | undefined>((state) => {
    if (state.version === version || !hasRecipients(settings, ['updates'], { skipIfChosen })) {
      return { state, result: undefined };
    }
    return { state: { ...state, version }, result: state.version };
  });
  if (previousVersion === undefined) return;
  const alert = formatRegularUpdateAlert(settings, version, status.currentVersion);
  if (!(await sendNotification(settings, 'updates', alert, { skipIfChosen }))) {
    updateState((state) => ({ state: { ...state, version: previousVersion }, result: undefined }));
  }
}
