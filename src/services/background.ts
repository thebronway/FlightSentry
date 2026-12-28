import cron, { ScheduledTask } from 'node-cron';
import { closeDb } from '../db';
import { hasDatabaseMigrationFailure } from '../db/migration';
import { settingsDb } from '../db/settings';
import { initDb } from '../db/init';
import { processNextFlight, expireOldFlights } from './scheduler';
import { syncGitHubMetadata } from './githubSync';
import { sendUpdateAlerts } from './updateAlerts';
import { scanAllEnabledAccounts } from './emailScanner';
import { checkMainSourceHealth } from './sourceAlerts';
import { sendInboxEmailAlert } from './notifications';
import { authDb } from '../db/auth';
import { inboxEmailsDb } from '../db/inboxEmails';
import { searchTelemetryDb } from '../db/searchTelemetry';

const SHUTDOWN_GRACE_MS = 15_000;

let isShuttingDown = false;
let activeSleepTimer: NodeJS.Timeout | null = null;
let activeSleepResolve: (() => void) | null = null;
let activeFlightJob: Promise<boolean> | null = null;
let activeEmailScan: Promise<void> | null = null;
let activeHealthCheck: Promise<void> | null = null;

const cronTasks: ScheduledTask[] = [];
const intervals: NodeJS.Timeout[] = [];

const interruptibleSleep = (ms: number): Promise<void> => {
  if (isShuttingDown) return Promise.resolve();
  return new Promise((resolve) => {
    activeSleepResolve = resolve;
    activeSleepTimer = setTimeout(() => {
      activeSleepTimer = null;
      activeSleepResolve = null;
      resolve();
    }, ms);
  });
};

const wakeSleep = (): void => {
  if (activeSleepTimer) {
    clearTimeout(activeSleepTimer);
    activeSleepTimer = null;
  }
  if (activeSleepResolve) {
    const resolve = activeSleepResolve;
    activeSleepResolve = null;
    resolve();
  }
};

// 1. Ensure DB exists before background worker starts querying it
initDb();
console.log('FlightSentry Background Worker initialized.');

const checkForUpdates = async (): Promise<void> => {
  try {
    await syncGitHubMetadata({ force: false });
    if (!isShuttingDown && !hasDatabaseMigrationFailure()) await sendUpdateAlerts();
  } catch (error) {
    console.error('[Updates] Update check error:', error);
  }
};
void checkForUpdates();

// 2. Main Queue Loop (Strict Single Queue)
const startWorkerLoop = async () => {
  while (!isShuttingDown) {
    try {
      if (hasDatabaseMigrationFailure()) {
        await interruptibleSleep(60000);
        continue;
      }

      activeFlightJob = processNextFlight();
      const processedJob = await activeFlightJob;
      activeFlightJob = null;

      if (isShuttingDown) break;

      if (processedJob) {
        // Delay Between Flights: Wait a random 1.5 to 3 minutes
        const delayMs = Math.floor(Math.random() * (180000 - 90000 + 1) + 90000);
        console.log(`Job complete. Sleeping for ${Math.round(delayMs / 1000)} seconds...`);
        await interruptibleSleep(delayMs);
      } else {
        // If no jobs are due or circuit breaker active, poll gently every 60 seconds
        await interruptibleSleep(60000);
      }
    } catch (error) {
      activeFlightJob = null;
      if (isShuttingDown) break;
      console.error('Worker loop encountered an error:', error);
      await interruptibleSleep(60000); // Fallback sleep on crash
    }
  }
};

void startWorkerLoop();

// 3. Expiration Cleanup Schedule (Runs daily at midnight UTC)
cronTasks.push(
  cron.schedule('0 0 * * *', () => {
    if (isShuttingDown || hasDatabaseMigrationFailure()) return;
    try {
      console.log('🧹 Running daily flight expiration sweep.');
      const settings = settingsDb.get();
      expireOldFlights(settings.timezone);
    } catch (error) {
      console.error('Worker error during expiration sweep:', error);
    }
  })
);

// 4. GitHub Release & Announcement Sync Check (Evaluated hourly; fetches at most once every 24h)
cronTasks.push(
  cron.schedule('15 * * * *', () => {
    if (isShuttingDown) return;
    void checkForUpdates();
  })
);

// 5. Multi-Account IMAP Email Scanner Polling Loop
let lastEmailScanAtMs = 0;
let isEmailScanRunning = false;

const runScheduledEmailScan = async (): Promise<void> => {
  if (isShuttingDown || isEmailScanRunning || hasDatabaseMigrationFailure()) return;
  try {
    const settings = settingsDb.get();
    if (settings.emailScannerEnabled !== 1) return;

    const intervalMinutes = Math.max(5, settings.emailScannerPollIntervalMinutes || 15);
    const intervalMs = intervalMinutes * 60 * 1000;
    const nowMs = Date.now();

    if (lastEmailScanAtMs > 0 && nowMs - lastEmailScanAtMs < intervalMs) {
      return;
    }

    isEmailScanRunning = true;
    lastEmailScanAtMs = nowMs;

    const result = await scanAllEnabledAccounts('worker');
    if (result.totalEventsAdded > 0) {
      console.log(
        `[EmailScanner] Added ${result.totalEventsAdded} new flight event(s) to the Inbox from ${result.scannedAccounts} mailbox(es).`
      );
      await sendInboxEmailAlert(settings, result.addedItems);
    }
  } catch (error) {
    console.error('[EmailScanner] Worker polling error:', error);
  } finally {
    isEmailScanRunning = false;
  }
};

const triggerEmailScan = () => {
  if (isShuttingDown || isEmailScanRunning) return;
  const p = runScheduledEmailScan().finally(() => {
    if (activeEmailScan === p) activeEmailScan = null;
  });
  activeEmailScan = p;
};

triggerEmailScan();
intervals.push(
  setInterval(() => {
    triggerEmailScan();
  }, 60 * 1000)
);

// 6. Prune aged Message-ID deduplication entries and stale login attempts daily
cronTasks.push(
  cron.schedule('30 0 * * *', () => {
    if (isShuttingDown) return;
    try {
      inboxEmailsDb.pruneOldSeenMessages(90);
      authDb.pruneOldLoginAttempts(7);
    } catch (error) {
      console.error('[Maintenance] Error pruning old seen messages or login attempts:', error);
    }
  })
);

// 7. Prune stale search telemetry entries every 5 minutes
intervals.push(
  setInterval(() => {
    if (isShuttingDown) return;
    try {
      searchTelemetryDb.pruneStale();
    } catch (error) {
      console.error('[SearchTelemetry] Error pruning stale entries:', error);
    }
  }, 5 * 60 * 1000)
);

// 8. Check OpenFareScraper's health every 5 minutes, without running a search
let isHealthCheckRunning = false;

const runHealthCheck = async (): Promise<void> => {
  if (isShuttingDown || isHealthCheckRunning || hasDatabaseMigrationFailure()) return;
  isHealthCheckRunning = true;
  try {
    await checkMainSourceHealth();
  } catch (error) {
    console.error('[SourceAlerts] Health check error:', error);
  } finally {
    isHealthCheckRunning = false;
  }
};

const triggerHealthCheck = () => {
  if (isHealthCheckRunning) return;
  activeHealthCheck = runHealthCheck().finally(() => {
    activeHealthCheck = null;
  });
};

triggerHealthCheck();
intervals.push(setInterval(triggerHealthCheck, 5 * 60 * 1000));

// 9. Graceful Shutdown Handler
const gracefulShutdown = async (signal: string) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Worker] Received ${signal}. Initiating graceful shutdown...`);

  for (const task of cronTasks) {
    task.stop();
  }
  for (const timer of intervals) {
    clearInterval(timer);
  }
  wakeSleep();

  const inFlight: Promise<unknown>[] = [];
  if (activeFlightJob) inFlight.push(activeFlightJob);
  if (activeEmailScan) inFlight.push(activeEmailScan);
  if (activeHealthCheck) inFlight.push(activeHealthCheck);

  if (inFlight.length > 0) {
    console.log(`[Worker] Waiting for ${inFlight.length} active job(s) to finish...`);
    await Promise.race([
      Promise.allSettled(inFlight),
      new Promise((resolve) => setTimeout(resolve, SHUTDOWN_GRACE_MS)),
    ]);
  }

  closeDb();
  console.log('[Worker] SQLite checkpointed and closed. Exiting cleanly.');
  process.exit(0);
};

process.once('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});
process.once('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});