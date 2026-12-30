import db from '@/db';
import { encryptIfPlaintext, encryptSecret } from '@/services/crypto';
import { SETTINGS_SECRET_FIELDS } from '@/services/settings/secretMasking';
import { serializeIgnoredItineraries } from '@/utils/ignoredItineraries';
import { keepValidReturnAirports, TripAirports } from '@/utils/returnAirports';
import { serializeSearchWarnings } from '@/utils/searchWarnings';
import { normalizeScraperEngine } from '@/utils/scraperEngine';
import { isBlockedSsrfHost, isOfficialDiscordWebhookUrl, isOfficialSlackWebhookUrl, isSafeOutboundHttpUrl, isValidNetworkHost } from '@/utils/ssrfValidation';
import { parseNotificationChoices } from '@/utils/notificationChoices';
import { BackupImportSummary } from './types';

const SECRET_FIELD_SET = new Set<string>(SETTINGS_SECRET_FIELDS);

function getTableColumns(tableName: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function validateSettingField(key: string, value: unknown): { ok: boolean; value: unknown; warning?: string } {
  if (key === 'notificationChoices') {
    return { ok: true, value: JSON.stringify(parseNotificationChoices(value)) };
  }
  if (value === null || value === undefined || value === '') {
    return { ok: true, value: value === '' ? null : value };
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return { ok: true, value: null };

    if (key === 'openfareScraperUrl' || key === 'appBaseUrl') {
      if (!isSafeOutboundHttpUrl(trimmed)) {
        return { ok: false, value: null, warning: `Skipped unsafe URL for ${key}` };
      }
      return { ok: true, value: trimmed.replace(/\/+$/, '') };
    }
    if (key === 'genericWebhookUrl') {
      if (!isSafeOutboundHttpUrl(trimmed)) {
        return { ok: false, value: null, warning: 'Skipped unsafe genericWebhookUrl' };
      }
      return { ok: true, value: trimmed };
    }
    if (key === 'discordWebhookUrl') {
      if (!isOfficialDiscordWebhookUrl(trimmed)) {
        return { ok: false, value: null, warning: 'Skipped invalid discordWebhookUrl' };
      }
      return { ok: true, value: trimmed };
    }
    if (key === 'slackWebhookUrl') {
      if (!isOfficialSlackWebhookUrl(trimmed)) {
        return { ok: false, value: null, warning: 'Skipped invalid slackWebhookUrl' };
      }
      return { ok: true, value: trimmed };
    }
    if (key === 'smtpHost') {
      if (!isValidNetworkHost(trimmed) || isBlockedSsrfHost(trimmed)) {
        return { ok: false, value: null, warning: 'Skipped unsafe smtpHost' };
      }
      return { ok: true, value: trimmed };
    }
  }

  return { ok: true, value };
}

export function importBackupJson(rawPayload: unknown): BackupImportSummary {
  if (!isPlainObject(rawPayload)) {
    throw new Error('Backup file must be a valid JSON object.');
  }

  const hasKnownFormat = rawPayload.format === 'flightsentry-backup';
  const hasAnySection =
    isPlainObject(rawPayload.settings) ||
    Array.isArray(rawPayload.imapAccounts) ||
    Array.isArray(rawPayload.flights);

  if (!hasKnownFormat && !hasAnySection) {
    throw new Error(
      'Unrecognized backup file format. Expected a FlightSentry JSON backup containing settings, imapAccounts, or flights.'
    );
  }

  const summary: BackupImportSummary = {
    settingsUpdated: false,
    secretsImported: 0,
    imapAccountsImported: 0,
    flightsImported: 0,
    priceHistoryImported: 0,
    scheduleAlertsImported: 0,
    strippedUnknownFields: 0,
    warnings: [],
  };

  const settingsCols = getTableColumns('settings');
  const imapCols = getTableColumns('imap_accounts');
  const flightCols = getTableColumns('flights');
  const historyCols = getTableColumns('price_history');
  const scheduleAlertCols = getTableColumns('flight_schedule_alerts');

  const tx = db.transaction(() => {
    // 1. Settings (lenient: strip unknown legacy keys, keep schema defaults for omitted columns)
    if (isPlainObject(rawPayload.settings)) {
      const setClauses: string[] = [];
      const params: Record<string, unknown> = {};

      for (const [key, rawVal] of Object.entries(rawPayload.settings)) {
        if (key === 'id') continue;
        if (!settingsCols.has(key)) {
          summary.strippedUnknownFields += 1;
          continue;
        }
        if (rawVal === undefined) continue;

        const checked = validateSettingField(key, rawVal);
        if (!checked.ok) {
          if (checked.warning) summary.warnings.push(checked.warning);
          continue;
        }

        if (SECRET_FIELD_SET.has(key)) {
          const strVal = typeof checked.value === 'string' ? checked.value.trim() : '';
          if (strVal) {
            params[key] = encryptIfPlaintext(strVal);
            summary.secretsImported += 1;
          } else {
            params[key] = null;
          }
        } else if (typeof checked.value === 'boolean') {
          params[key] = checked.value ? 1 : 0;
        } else {
          params[key] = checked.value;
        }

        setClauses.push(`${key} = @${key}`);
      }

      if (setClauses.length > 0) {
        db.prepare(`UPDATE settings SET ${setClauses.join(', ')} WHERE id = 1`).run(params);
        summary.settingsUpdated = true;
      }
    }

    // 2. IMAP Accounts (re-encrypt plaintext passwords with active ENCRYPTION_SECRET)
    if (Array.isArray(rawPayload.imapAccounts)) {
      const now = new Date().toISOString();
      const existingRows = db
        .prepare('SELECT host, username, folder, encryptedPassword FROM imap_accounts')
        .all() as Array<{
        host: string;
        username: string;
        folder: string;
        encryptedPassword: string;
      }>;
      const existingPassMap = new Map<string, string>();
      for (const row of existingRows) {
        existingPassMap.set(
          `${row.host.toLowerCase()}|${row.username.toLowerCase()}|${row.folder}`,
          row.encryptedPassword
        );
      }

      for (const rawAcc of rawPayload.imapAccounts) {
        if (!isPlainObject(rawAcc)) continue;

        const host = typeof rawAcc.host === 'string' ? rawAcc.host.trim().toLowerCase() : '';
        const username = typeof rawAcc.username === 'string' ? rawAcc.username.trim() : '';
        const label = typeof rawAcc.label === 'string' ? rawAcc.label.trim() : '';
        const folder =
          typeof rawAcc.folder === 'string' && rawAcc.folder.trim()
            ? rawAcc.folder.trim()
            : 'INBOX';

        if (!host || !username || !label) {
          summary.warnings.push('Skipped incomplete IMAP account entry.');
          continue;
        }
        if (!isValidNetworkHost(host) || isBlockedSsrfHost(host)) {
          summary.warnings.push(`Skipped IMAP account "${label}" with unsafe host.`);
          continue;
        }

        const rawPassword = typeof rawAcc.password === 'string' ? rawAcc.password.trim() : '';
        const lookupKey = `${host}|${username.toLowerCase()}|${folder}`;
        let encryptedPassword: string | null = null;

        if (rawPassword) {
          encryptedPassword = encryptSecret(rawPassword);
          summary.secretsImported += 1;
        } else if (existingPassMap.has(lookupKey)) {
          encryptedPassword = existingPassMap.get(lookupKey)!;
        } else {
          summary.warnings.push(
            `Skipped IMAP account "${label}" because backup did not include its password.`
          );
          continue;
        }

        // Strip unknown keys from rawAcc for telemetry
        for (const k of Object.keys(rawAcc)) {
          if (k !== 'id' && k !== 'password' && !imapCols.has(k)) {
            summary.strippedUnknownFields += 1;
          }
        }

        const existingMatch = db
          .prepare('SELECT id FROM imap_accounts WHERE host = ? AND username = ? AND folder = ?')
          .get(host, username, folder) as { id: number } | undefined;

        const port =
          typeof rawAcc.port === 'number' && rawAcc.port >= 1 && rawAcc.port <= 65535
            ? Math.round(rawAcc.port)
            : 993;
        const tls = rawAcc.tls === 0 || rawAcc.tls === false ? 0 : 1;
        const enabled = rawAcc.enabled === 0 || rawAcc.enabled === false ? 0 : 1;
        const lastUid =
          typeof rawAcc.lastUid === 'number' && rawAcc.lastUid >= 0
            ? Math.floor(rawAcc.lastUid)
            : 0;
        const uidValidity = typeof rawAcc.uidValidity === 'number' ? rawAcc.uidValidity : null;
        const baselineTimestamp =
          typeof rawAcc.baselineTimestamp === 'string' && rawAcc.baselineTimestamp
            ? rawAcc.baselineTimestamp
            : now;

        if (existingMatch) {
          db.prepare(`
            UPDATE imap_accounts SET
              label = @label,
              port = @port,
              tls = @tls,
              encryptedPassword = @encryptedPassword,
              enabled = @enabled,
              lastUid = @lastUid,
              uidValidity = @uidValidity,
              baselineTimestamp = @baselineTimestamp,
              updatedAt = @now
            WHERE id = @id
          `).run({
            id: existingMatch.id,
            label,
            port,
            tls,
            encryptedPassword,
            enabled,
            lastUid,
            uidValidity,
            baselineTimestamp,
            now,
          });
        } else {
          db.prepare(`
            INSERT INTO imap_accounts (
              label, host, port, tls, username, encryptedPassword, folder, enabled,
              lastUid, uidValidity, baselineTimestamp, createdAt, updatedAt
            ) VALUES (
              @label, @host, @port, @tls, @username, @encryptedPassword, @folder, @enabled,
              @lastUid, @uidValidity, @baselineTimestamp, @now, @now
            )
          `).run({
            label,
            host,
            port,
            tls,
            username,
            encryptedPassword,
            folder,
            enabled,
            lastUid,
            uidValidity,
            baselineTimestamp,
            now,
          });
        }

        summary.imapAccountsImported += 1;
      }
    }

    // 3. Flights & Price History (replace atomically and remap flightId foreign keys)
    if (Array.isArray(rawPayload.flights)) {
      const now = new Date().toISOString();
      db.prepare('DELETE FROM flights').run();

      const flightIdMap = new Map<number, number>();

      for (const rawFlight of rawPayload.flights) {
        if (!isPlainObject(rawFlight)) continue;
        const oldId = typeof rawFlight.id === 'number' ? rawFlight.id : null;

        const cols: string[] = [];
        const params: Record<string, unknown> = {};

        for (const [key, val] of Object.entries(rawFlight)) {
          if (key === 'id') continue;
          if (!flightCols.has(key)) {
            summary.strippedUnknownFields += 1;
            continue;
          }
          if (val === undefined) continue;
          cols.push(key);
          params[key] = typeof val === 'boolean' ? (val ? 1 : 0) : val;
        }

        // Enforce schema.ts invariants for legacy backups
        if (!params.createdAt) {
          cols.push('createdAt');
          params.createdAt = now;
        }
        if (!params.updatedAt) {
          cols.push('updatedAt');
          params.updatedAt = now;
        }
        if (params.isManual === 1 && params.isPaused !== 1) {
          if (!cols.includes('isPaused')) cols.push('isPaused');
          params.isPaused = 1;
        }
        if ((params.isPaused === 1 || params.status === 'Past') && params.nextCheckAt !== null) {
          if (!cols.includes('nextCheckAt')) cols.push('nextCheckAt');
          params.nextCheckAt = null;
        }
        if (params.status === 'Booked' && !cols.includes('wasBooked')) {
          cols.push('wasBooked');
          params.wasBooked = 1;
        }
        if (cols.includes('ignoredItineraries')) {
          params.ignoredItineraries = serializeIgnoredItineraries(
            params.ignoredItineraries as string | null
          );
        }
        if (
          params.tripType === 'round_trip' &&
          (typeof params.returnDate !== 'string' ||
            !params.returnDate.trim() ||
            (typeof params.departureDate === 'string' && params.returnDate < params.departureDate))
        ) {
          params.tripType = 'one_way';
          if (!cols.includes('returnDate')) cols.push('returnDate');
          params.returnDate = null;
        }
        if (cols.includes('returnOrigin') || cols.includes('returnDestination')) {
          const returnAirports = keepValidReturnAirports(params as TripAirports);
          cols.push('returnOrigin', 'returnDestination');
          Object.assign(params, returnAirports);
        }
        if (cols.includes('departureFlexDays')) {
          const rawFlex = Number(params.departureFlexDays);
          const clamped = Number.isInteger(rawFlex) ? Math.min(3, Math.max(0, rawFlex)) : 0;
          const effectiveTripType = params.tripType || 'one_way';
          const effectiveSearchMode = params.searchMode || 'Route';
          params.departureFlexDays =
            effectiveTripType === 'one_way' && effectiveSearchMode === 'Route' ? clamped : 0;
        }
        if (cols.includes('departureFlexDirection')) {
          const rawDir = params.departureFlexDirection;
          params.departureFlexDirection =
            rawDir === 'before' || rawDir === 'after' || rawDir === 'both' ? rawDir : 'both';
        }

        const uniqueCols = Array.from(new Set(cols));
        if (uniqueCols.length === 0) continue;

        const placeholders = uniqueCols.map((c) => `@${c}`).join(', ');
        const info = db
          .prepare(`INSERT INTO flights (${uniqueCols.join(', ')}) VALUES (${placeholders})`)
          .run(params);

        const newId = Number(info.lastInsertRowid);
        if (oldId !== null) {
          flightIdMap.set(oldId, newId);
        }
        summary.flightsImported += 1;
      }

      if (Array.isArray(rawPayload.priceHistory)) {
        for (const rawHist of rawPayload.priceHistory) {
          if (!isPlainObject(rawHist)) continue;
          const oldFlightId = typeof rawHist.flightId === 'number' ? rawHist.flightId : null;
          if (oldFlightId === null || !flightIdMap.has(oldFlightId)) continue;

          const cols: string[] = ['flightId'];
          const params: Record<string, unknown> = {
            flightId: flightIdMap.get(oldFlightId)!,
          };

          for (const [key, val] of Object.entries(rawHist)) {
            if (key === 'id' || key === 'flightId') continue;
            if (!historyCols.has(key)) {
              summary.strippedUnknownFields += 1;
              continue;
            }
            if (val === undefined) continue;
            cols.push(key);
            params[key] =
              key === 'scraperEngine'
                ? normalizeScraperEngine(val)
                : key === 'searchWarnings'
                ? serializeSearchWarnings(val)
                : val;
          }

          const uniqueCols = Array.from(new Set(cols));
          const placeholders = uniqueCols.map((c) => `@${c}`).join(', ');
          db.prepare(
            `INSERT INTO price_history (${uniqueCols.join(', ')}) VALUES (${placeholders})`
          ).run(params);
          summary.priceHistoryImported += 1;
        }
      }

      if (Array.isArray(rawPayload.scheduleAlerts)) {
        for (const rawAlert of rawPayload.scheduleAlerts) {
          if (!isPlainObject(rawAlert)) continue;
          const oldFlightId = typeof rawAlert.flightId === 'number' ? rawAlert.flightId : null;
          if (oldFlightId === null || !flightIdMap.has(oldFlightId)) continue;

          const cols: string[] = ['flightId'];
          const params: Record<string, unknown> = { flightId: flightIdMap.get(oldFlightId)! };
          for (const [key, val] of Object.entries(rawAlert)) {
            if (key === 'id' || key === 'flightId') continue;
            if (!scheduleAlertCols.has(key)) {
              summary.strippedUnknownFields += 1;
              continue;
            }
            if (val === undefined) continue;
            cols.push(key);
            params[key] = val;
          }

          const placeholders = cols.map((c) => `@${c}`).join(', ');
          try {
            db.prepare(
              `INSERT INTO flight_schedule_alerts (${cols.join(', ')}) VALUES (${placeholders})`
            ).run(params);
            summary.scheduleAlertsImported += 1;
          } catch {
            summary.warnings.push('Skipped a schedule change alert that could not be restored.');
          }
        }
      }
    }
  });

  tx();
  return summary;
}