import type { Settings } from '@/types';
import { formatShortDateInTimezone, formatTimeInTimezone } from '@/utils/date';
import { AlertPayload, AlertRow, renderAlert } from './alertLayout';
import { MISSING_APP_URL_NOTE, resolveBaseUrl } from './shared';

/** A backup source and the credits it has left. `creditsLeft` is null when it has no limit. */
export interface BackupSummary {
  name: string;
  creditsLeft: number | null;
  quota: number;
}

type AlertSettings = Pick<Settings, 'appBaseUrl' | 'timezone' | 'timeFormat'>;

const PROBLEM_HEADINGS = {
  unreachable: 'OpenFareScraper cannot be reached',
  rejected: 'OpenFareScraper does not accept the API key',
  blocked: 'OpenFareScraper is blocked from searching',
} as const;

const shorten = (text: string) => (text.length > 300 ? `${text.slice(0, 297)}...` : text);

function creditsRow(backup: BackupSummary): AlertRow {
  return {
    label: 'Credits left',
    value: backup.creditsLeft === null ? 'No limit' : `${backup.creditsLeft} of ${backup.quota}`,
  };
}

function footerAndAction(settings: AlertSettings) {
  const baseUrl = resolveBaseUrl(settings.appBaseUrl);
  return {
    actions: baseUrl ? [{ label: 'Open Data Sources', url: `${baseUrl}/settings/data-sources`, primary: true }] : [],
    footer: baseUrl ? undefined : MISSING_APP_URL_NOTE,
  };
}

function formatMoment(iso: string, settings: AlertSettings): string {
  const time = formatTimeInTimezone(iso, settings.timezone, settings.timeFormat);
  return time ? `${formatShortDateInTimezone(iso, settings.timezone)}, ${time}` : '';
}

export function formatSourceProblemAlert(
  settings: AlertSettings,
  problem: { kind: keyof typeof PROBLEM_HEADINGS; since: string; reason: string; retryAfter: string | null },
  backup: BackupSummary | null
): AlertPayload {
  const rows: AlertRow[] = [
    { label: 'Reason', value: shorten(problem.reason) },
    { label: 'Since', value: formatMoment(problem.since, settings) },
  ];
  const retry = problem.retryAfter ? formatMoment(problem.retryAfter, settings) : '';
  if (retry) rows.push({ label: 'Tries again', value: retry });
  if (backup) rows.push({ label: 'Backup source', value: backup.name }, creditsRow(backup));

  return renderAlert({
    subject: PROBLEM_HEADINGS[problem.kind],
    tone: 'negative',
    label: 'OpenFareScraper Problem',
    heading: PROBLEM_HEADINGS[problem.kind],
    intro: backup
      ? `Price checks will use ${backup.name} until this is fixed.`
      : 'There is no backup source to use, so prices will not update until this is fixed.',
    sections: [{ rows }],
    ...footerAndAction(settings),
  });
}

export function formatBackupInUseAlert(settings: AlertSettings, backup: BackupSummary, reason: string): AlertPayload {
  return renderAlert({
    subject: `Price checks are using ${backup.name}`,
    tone: 'warning',
    label: 'Backup Source in Use',
    heading: `Price checks are using ${backup.name}`,
    intro: 'OpenFareScraper could not be used, so checks are spending backup credits.',
    sections: [{ rows: [{ label: 'Reason', value: shorten(reason) }, creditsRow(backup)] }],
    ...footerAndAction(settings),
  });
}

export function formatLowCreditsAlert(settings: AlertSettings, backup: BackupSummary, resetDate: string | null): AlertPayload {
  const heading = backup.creditsLeft === 0 ? `${backup.name} has no credits left` : `${backup.name} credits are low`;
  const rows = [creditsRow(backup)];
  if (resetDate) rows.push({ label: 'Resets on', value: resetDate });
  return renderAlert({
    subject: heading,
    tone: 'warning',
    label: 'Backup Source in Use',
    heading,
    intro: backup.creditsLeft === 0 ? `Price checks cannot use ${backup.name} until it has credits again.` : undefined,
    sections: [{ rows }],
    ...footerAndAction(settings),
  });
}

export function formatSourceRecoveredAlert(settings: AlertSettings): AlertPayload {
  return renderAlert({
    subject: 'OpenFareScraper is working again',
    tone: 'positive',
    label: 'OpenFareScraper Recovered',
    heading: 'OpenFareScraper is working again',
    intro: 'Price checks are using it as the main source.',
    sections: [],
    ...footerAndAction(settings),
  });
}
