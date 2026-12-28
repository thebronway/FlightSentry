import type { Settings } from '@/types';
import { alertStateDb } from '@/db/alertState';
import { settingsDb } from '@/db/settings';
import type { DataSourceResult } from '@/services/providers/datasource';
import { BackupProviderKey, getBackupCreditsLeft, isMainSourceUsable, resolveSourceOrder } from '@/services/providers/sourceOrder';
import { formatProviderLabel } from '@/services/searchTelemetry';
import { hasRecipients, sendNotification } from '@/services/notifications';
import { BackupSummary, formatBackupInUseAlert, formatLowCreditsAlert, formatSourceProblemAlert, formatSourceRecoveredAlert } from '@/services/notifications/templates/sourceAlerts';
import { formatAlertDate } from '@/services/notifications/templates/shared';
import type { AlertType } from '@/utils/notificationChoices';
import { applyBackupCheck, applyHealthCheck, applyMainSourceCheck, BackupCause, CreditAlert, EMPTY_BACKUP, EMPTY_SOURCE_ALERT_STATE, isBackupUseReported, SourceAlertState } from './decisions';
import { observeMainSource } from './observe';

const STATE_KEY = 'sources';
const LOW_CREDIT_SHARE = 0.2;

const updateState = <R>(change: (state: SourceAlertState) => { state: SourceAlertState; result: R }): R =>
  alertStateDb.update(STATE_KEY, EMPTY_SOURCE_ALERT_STATE, change);

const patchState = (change: (state: SourceAlertState) => SourceAlertState): void =>
  updateState((state) => ({ state: change(state), result: undefined }));

function summarizeBackup(settings: Settings, key: BackupProviderKey): BackupSummary {
  const left = getBackupCreditsLeft(settings, key);
  return {
    name: formatProviderLabel(key),
    creditsLeft: Number.isFinite(left) ? left : null,
    quota: key === 'serpapi' ? settings.serpApiQuota : settings.searchApiQuota,
  };
}

function nextBackup(settings: Settings): BackupSummary | null {
  const key = resolveSourceOrder(settings, { needsCheckedBags: false }).find(
    (source): source is BackupProviderKey => source !== 'openfarescraper'
  );
  return key ? summarizeBackup(settings, key) : null;
}

async function sendRecovery(settings: Settings, types: AlertType[]): Promise<void> {
  if (types.length === 0 || settings.recoveryAlertsEnabled === 0) return;
  await sendNotification(settings, types, formatSourceRecoveredAlert(settings));
}

/**
 * Checks OpenFareScraper's health and alerts once when a problem lasts. An alert is marked as sent
 * before sending, so the worker and the web process cannot both send it, and unmarked if sending fails.
 */
export async function checkMainSourceHealth(now: Date = new Date()): Promise<void> {
  const settings = settingsDb.get();
  if (!isMainSourceUsable(settings) || settings.globalPause === 1) {
    if (alertStateDb.get(STATE_KEY, EMPTY_SOURCE_ALERT_STATE).problem) {
      patchState((state) => ({ ...state, problem: null }));
    }
    return;
  }

  const observation = await observeMainSource(settings);
  const backup = nextBackup(settings);

  const decision = updateState((previous) => {
    const { state, problemDue, recoveredTypes } = applyHealthCheck(previous, observation, now);
    const types: AlertType[] = backup ? ['openfarescraper', 'backup'] : ['openfarescraper'];
    // Channels already told that a backup took over because of this problem do not need it again
    const skipIfChosen: AlertType | undefined =
      state.backup.alertedTypes && state.backup.cause === 'problem' ? 'backup' : undefined;
    const send = problemDue && hasRecipients(settings, types, { skipIfChosen });
    if (send && state.problem) state.problem = { ...state.problem, alertedTypes: types };
    return { state, result: { problem: send ? state.problem : null, types, skipIfChosen, recoveredTypes } };
  });

  if (decision.problem && observation.status === 'problem') {
    const alert = formatSourceProblemAlert(settings, { ...observation, since: decision.problem.since }, backup);
    if (!(await sendNotification(settings, decision.types, alert, { skipIfChosen: decision.skipIfChosen }))) {
      patchState((state) => ({ ...state, problem: state.problem && { ...state.problem, alertedTypes: null } }));
    }
  }
  await sendRecovery(settings, decision.recoveredTypes);
}

async function resolveBackupCause(
  settings: Settings,
  failure: DataSourceResult['mainSourceFailure']
): Promise<{ cause: BackupCause; reason: string } | null> {
  if (!failure) {
    // OpenFareScraper was not tried. Only a pause is worth reporting: without it, backups are the normal source.
    const isPaused = isMainSourceUsable({ ...settings, openfareScraperPaused: 0 }) && !isMainSourceUsable(settings);
    return isPaused ? { cause: 'paused', reason: 'OpenFareScraper is paused in FlightSentry.' } : null;
  }
  if (failure.status === 'Paused') return { cause: 'paused', reason: failure.reason };
  if ((await observeMainSource(settings)).status === 'problem') return { cause: 'problem', reason: failure.reason };
  return { cause: failure.status === 'RateLimited' ? 'limit' : 'failed', reason: failure.reason };
}

/** Records which source a finished price check used, and alerts when backups take over or run low. */
export async function recordCheckSource(result: DataSourceResult, now: Date = new Date()): Promise<void> {
  if ((result.status !== 'Success' && result.status !== 'SoldOut') || !result.sourceUsed) return;
  const settings = settingsDb.get();

  if (result.sourceUsed === 'openfarescraper') {
    const recoveredTypes = updateState((previous) => {
      const { state, recoveredTypes: types } = applyMainSourceCheck(previous);
      return { state, result: types };
    });
    await sendRecovery(settings, recoveredTypes);
    return;
  }

  const key = result.sourceUsed;
  const backup = summarizeBackup(settings, key);
  const resetDate = (key === 'serpapi' ? settings.serpApiResetDate : settings.searchApiResetDate) || null;
  const period = `${resetDate ?? 'once'}|${backup.quota}`;
  const level: CreditAlert['level'] | null =
    backup.creditsLeft === 0
      ? 'empty'
      : backup.creditsLeft !== null && backup.creditsLeft <= backup.quota * LOW_CREDIT_SHARE
      ? 'low'
      : null;

  const isReported = isBackupUseReported(alertStateDb.get(STATE_KEY, EMPTY_SOURCE_ALERT_STATE));
  const cause = isReported
    ? { cause: 'failed' as const, reason: '' }
    : await resolveBackupCause(settings, result.mainSourceFailure);

  const due = updateState((previous) => {
    const { state, backupDue } = cause
      ? applyBackupCheck(previous, cause.cause, now)
      : { state: { ...previous, backup: EMPTY_BACKUP }, backupDue: false };
    const canSend = hasRecipients(settings, ['backup']);
    const sendInUse = backupDue && canSend;
    const lastCreditAlert = previous.lowCreditsAlerted[key];
    const isLevelReported =
      lastCreditAlert?.period === period && (lastCreditAlert.level === level || lastCreditAlert.level === 'empty');
    const sendLow = level !== null && canSend && !isLevelReported;
    if (sendInUse) {
      state.backup = { ...state.backup, alertedTypes: ['backup'] };
      state.lastBackupAlertAt = now.toISOString();
    }
    // The backup alert already shows the credits left
    if (sendLow && level) state.lowCreditsAlerted = { ...state.lowCreditsAlerted, [key]: { period, level } };
    return {
      state,
      result: { sendInUse, sendLow, previousAlertAt: previous.lastBackupAlertAt, lastCreditAlert },
    };
  });

  const forgetLowCredits = (state: SourceAlertState): SourceAlertState =>
    due.sendLow ? { ...state, lowCreditsAlerted: { ...state.lowCreditsAlerted, [key]: due.lastCreditAlert } } : state;

  if (due.sendInUse && cause) {
    if (!(await sendNotification(settings, 'backup', formatBackupInUseAlert(settings, backup, cause.reason)))) {
      patchState((state) =>
        forgetLowCredits({
          ...state,
          backup: { ...state.backup, alertedTypes: null },
          lastBackupAlertAt: due.previousAlertAt,
        })
      );
    }
  } else if (due.sendLow) {
    const alert = formatLowCreditsAlert(settings, backup, resetDate ? formatAlertDate(resetDate) : null);
    if (!(await sendNotification(settings, 'backup', alert))) patchState(forgetLowCredits);
  }
}
