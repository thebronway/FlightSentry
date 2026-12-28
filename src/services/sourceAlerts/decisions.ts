import type { AlertType } from '@/utils/notificationChoices';
import type { SourceObservation, SourceProblemKind } from './observe';

const MINUTE_MS = 60_000;
export const FAILED_CHECKS_BEFORE_ALERT = 3;
export const BLOCKED_MINUTES_BEFORE_ALERT = 30;
export const BACKUP_CHECKS_BEFORE_ALERT = 2;
const BACKUP_ALERT_GAP_HOURS = 24;
const GOOD_CHECKS_TO_RECOVER = 2;
/** A cooldown ends before anyone knows whether the block is gone, so wait longer. */
const GOOD_CHECKS_TO_RECOVER_FROM_BLOCK = 3;
/** After a longer gap, such as a restart, an unreported problem starts counting again. */
const STALE_AFTER_MINUTES = 15;

/** Why a backup was used. `failed` is one search that failed while OpenFareScraper was available. */
export type BackupCause = 'problem' | 'limit' | 'paused' | 'failed';

/** `period` identifies one quota period, so each level alerts once in it. */
export interface CreditAlert {
  period: string;
  level: 'low' | 'empty';
}

export interface SourceAlertState {
  lastHealthCheckAt: string | null;
  problem: {
    kind: SourceProblemKind;
    since: string;
    failedChecks: number;
    goodChecks: number;
    alertedTypes: AlertType[] | null; // Set once the alert was sent
  } | null;
  backup: { streak: number; cause: BackupCause | null; alertedTypes: AlertType[] | null };
  lastBackupAlertAt: string | null;
  lowCreditsAlerted: { serpapi?: CreditAlert; searchapi?: CreditAlert }; // The last credit alert of each backup
}

export const EMPTY_BACKUP: SourceAlertState['backup'] = { streak: 0, cause: null, alertedTypes: null };

export const EMPTY_SOURCE_ALERT_STATE: SourceAlertState = {
  lastHealthCheckAt: null,
  problem: null,
  backup: EMPTY_BACKUP,
  lastBackupAlertAt: null,
  lowCreditsAlerted: {},
};

const mergeTypes = (...lists: (AlertType[] | null | undefined)[]): AlertType[] =>
  Array.from(new Set(lists.flatMap((list) => list ?? [])));

export interface HealthDecision {
  state: SourceAlertState;
  problemDue: boolean;
  recoveredTypes: AlertType[]; // Empty when no recovery message is needed
}

export function applyHealthCheck(
  previous: SourceAlertState,
  observation: SourceObservation,
  now: Date
): HealthDecision {
  const minutesSince = (iso: string) => (now.getTime() - Date.parse(iso)) / MINUTE_MS;
  const state: SourceAlertState = { ...previous, lastHealthCheckAt: now.toISOString() };
  const isStale =
    !previous.lastHealthCheckAt || minutesSince(previous.lastHealthCheckAt) > STALE_AFTER_MINUTES;
  const current = previous.problem && (previous.problem.alertedTypes || !isStale) ? previous.problem : null;
  state.problem = current;

  if (observation.status === 'problem') {
    const continues = current && (current.alertedTypes || current.kind === observation.kind);
    const problem = continues
      ? { ...current, failedChecks: current.failedChecks + 1, goodChecks: 0 }
      : { kind: observation.kind, since: now.toISOString(), failedChecks: 1, goodChecks: 0, alertedTypes: null };
    state.problem = problem;
    const lastedLongEnough =
      problem.kind === 'blocked'
        ? minutesSince(problem.since) >= BLOCKED_MINUTES_BEFORE_ALERT - 0.5
        : problem.failedChecks >= FAILED_CHECKS_BEFORE_ALERT;
    return { state, problemDue: !problem.alertedTypes && lastedLongEnough, recoveredTypes: [] };
  }

  if (observation.status === 'ok' && current) {
    const goodChecks = current.goodChecks + 1;
    const needed = current.kind === 'blocked' ? GOOD_CHECKS_TO_RECOVER_FROM_BLOCK : GOOD_CHECKS_TO_RECOVER;
    if (goodChecks < needed) {
      state.problem = { ...current, goodChecks };
    } else {
      const endsBackup = previous.backup.cause === 'problem';
      state.problem = null;
      if (endsBackup) state.backup = EMPTY_BACKUP;
      return {
        state,
        problemDue: false,
        recoveredTypes: mergeTypes(current.alertedTypes, endsBackup ? previous.backup.alertedTypes : null),
      };
    }
  }
  return { state, problemDue: false, recoveredTypes: [] };
}

/** A price check used OpenFareScraper, which proves that it works again. */
export function applyMainSourceCheck(previous: SourceAlertState): {
  state: SourceAlertState;
  recoveredTypes: AlertType[];
} {
  return {
    state: { ...previous, problem: null, backup: EMPTY_BACKUP },
    recoveredTypes: mergeTypes(previous.problem?.alertedTypes, previous.backup.alertedTypes),
  };
}

/** True when the user already knows that backups are in use. */
export function isBackupUseReported(state: SourceAlertState): boolean {
  return Boolean(state.backup.alertedTypes || state.problem?.alertedTypes?.includes('backup'));
}

/** A price check used a backup source. */
export function applyBackupCheck(
  previous: SourceAlertState,
  cause: BackupCause,
  now: Date
): { state: SourceAlertState; backupDue: boolean } {
  const reported = isBackupUseReported(previous);
  const streak = previous.backup.streak + 1;
  const state: SourceAlertState = {
    ...previous,
    backup: { ...previous.backup, streak, cause: reported ? previous.backup.cause : cause },
  };
  // Limits reset every hour, so do not repeat the same news all day
  const isRecent =
    cause !== 'problem' &&
    previous.lastBackupAlertAt !== null &&
    now.getTime() - Date.parse(previous.lastBackupAlertAt) < BACKUP_ALERT_GAP_HOURS * 60 * MINUTE_MS;
  const isConfirmed = cause !== 'failed' || streak >= BACKUP_CHECKS_BEFORE_ALERT;
  return { state, backupDue: !reported && !isRecent && isConfirmed };
}
