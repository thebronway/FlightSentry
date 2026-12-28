import type { AnnouncementItem, Settings, UpdateBannerStatus } from '@/types';
import { AlertPayload, renderAlert } from './alertLayout';
import { resolveBaseUrl } from './shared';

const CHANGELOG_URL = 'https://github.com/thebronway/FlightSentry/blob/main/CHANGELOG.md';

/** Announcements use a little Markdown, which would show as symbols in an email. */
const plainMessage = (text: string) =>
  text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/[*`]/g, '');

const openAppAction = (settings: Pick<Settings, 'appBaseUrl'>) => {
  const baseUrl = resolveBaseUrl(settings.appBaseUrl);
  return baseUrl ? [{ label: 'Open FlightSentry', url: `${baseUrl}/dashboard` }] : [];
};

const versionRows = (latest: string | null, current: string) => [
  ...(latest ? [{ label: 'Latest version', value: `v${latest}` }] : []),
  { label: 'Your version', value: `v${current}` },
];

export function formatSecurityUpdateAlert(
  settings: Pick<Settings, 'appBaseUrl'>,
  notice: AnnouncementItem,
  status: Pick<UpdateBannerStatus, 'latestVersion' | 'currentVersion'>
): AlertPayload {
  return renderAlert({
    subject: `Security update for FlightSentry: ${notice.title}`,
    tone: 'negative',
    label: 'Critical Security Update',
    heading: notice.title,
    intro: plainMessage(notice.message),
    sections: [{ rows: versionRows(status.latestVersion, status.currentVersion) }],
    actions: [
      { label: notice.linkText?.trim() || 'Release Notes', url: notice.linkUrl || CHANGELOG_URL, primary: true },
      ...openAppAction(settings),
    ],
  });
}

export function formatRegularUpdateAlert(
  settings: Pick<Settings, 'appBaseUrl'>,
  latestVersion: string,
  currentVersion: string
): AlertPayload {
  return renderAlert({
    subject: `FlightSentry v${latestVersion} is available`,
    tone: 'info',
    label: 'Update Available',
    heading: `FlightSentry v${latestVersion} is available`,
    sections: [{ rows: versionRows(null, currentVersion) }],
    actions: [{ label: 'Release Notes', url: CHANGELOG_URL, primary: true }, ...openAppAction(settings)],
  });
}
